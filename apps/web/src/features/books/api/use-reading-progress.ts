import type { BookView, ChangeReadingStatusInput, UpdateReadingProgressInput } from "@app/shared";

import { BookViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { resetRelationshipReaderViews } from "@/features/character-relationships/api/relationship-mutation-effects";
import { ApiError } from "@/lib/http-client";
import {
  bookReadingControllerChangeReadingStatus,
  bookReadingControllerUpdateReadingProgress,
} from "@/shared/api/generated/endpoints/books/books";

import { bookChangeEffects } from "./book-change-effects";
import { bookKeys } from "./book-keys";
import { useBookMutationSync } from "./use-book-mutation-sync";

export function useChangeReadingStatus() {
  const queryClient = useQueryClient();
  const sync = useBookMutationSync();

  return useMutation({
    mutationFn: async (input: {
      id: string;
      payload: ChangeReadingStatusInput;
    }): Promise<BookView> =>
      BookViewSchema.parse(await bookReadingControllerChangeReadingStatus(input.id, input.payload)),
    onError: (error, input) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: bookKeys.detail(input.id) });
      }
    },
    onSuccess: (book) => {
      sync(book);
      void resetRelationshipReaderViews(queryClient);
      void bookChangeEffects.readerSourcesChanged(queryClient);
    },
  });
}

export function useUpdateReadingProgress() {
  const queryClient = useQueryClient();
  const sync = useBookMutationSync();

  return useMutation({
    mutationFn: async (input: {
      id: string;
      payload: UpdateReadingProgressInput;
    }): Promise<BookView> =>
      BookViewSchema.parse(
        await bookReadingControllerUpdateReadingProgress(input.id, input.payload),
      ),
    onSuccess: (book) => {
      sync(book);
      void resetRelationshipReaderViews(queryClient);
      void bookChangeEffects.readerSourcesChanged(queryClient);
    },
  });
}
