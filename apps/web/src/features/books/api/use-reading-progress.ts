import type { BookView, ChangeReadingStatusInput, UpdateReadingProgressInput } from "@app/shared";

import { BookViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import {
  bookReadingControllerChangeReadingStatus,
  bookReadingControllerUpdateReadingProgress,
} from "@/shared/api/generated/endpoints/books/books";

import { bookKeys } from "./book-keys";
import { refuseConflictingWrite } from "./book-write-conflicts";
import { bookWriteKeys } from "./book-write-keys";
import { useBookMutationSync, useBookWriteFailure } from "./use-book-mutation-sync";

export function useChangeReadingStatus() {
  const queryClient = useQueryClient();
  const sync = useBookMutationSync("readingChanged");
  const readingWriteFailed = useBookWriteFailure("readingChanged");

  return useMutation({
    mutationFn: async (input: {
      id: string;
      payload: ChangeReadingStatusInput;
    }): Promise<BookView> =>
      BookViewSchema.parse(await bookReadingControllerChangeReadingStatus(input.id, input.payload)),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => {
      if (isApiErrorStatus(error, HTTP_STATUS.conflict)) {
        void queryClient.invalidateQueries({ queryKey: bookKeys.detail(id) });
        return;
      }
      readingWriteFailed({ error, id });
    },
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

export function useUpdateReadingProgress() {
  const sync = useBookMutationSync("readingChanged");
  const readingWriteFailed = useBookWriteFailure("readingChanged");

  return useMutation({
    mutationFn: async (input: {
      id: string;
      payload: UpdateReadingProgressInput;
    }): Promise<BookView> =>
      BookViewSchema.parse(
        await bookReadingControllerUpdateReadingProgress(input.id, input.payload),
      ),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => readingWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}
