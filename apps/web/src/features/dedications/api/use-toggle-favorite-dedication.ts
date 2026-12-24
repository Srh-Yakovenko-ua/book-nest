import type { BookView } from "@app/shared";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";

import { BookViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { refuseConflictingWrite } from "@/features/books/api/book-write-conflicts";
import { bookWriteKeys, pendingBookWrites } from "@/features/books/api/book-write-keys";
import { booksControllerUpdate } from "@/shared/api/generated/endpoints/books/books";

import type { DedicationsPage } from "./use-dedications";

import { dedicationKeys } from "./dedication-keys";

type ToggleFavoriteDedicationInput = {
  id: string;
  isFavoriteDedication: boolean;
};

export function useToggleFavoriteDedication() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      isFavoriteDedication,
    }: ToggleFavoriteDedicationInput): Promise<BookView> =>
      BookViewSchema.parse(await booksControllerUpdate(id, { isFavoriteDedication })),
    mutationKey: bookWriteKeys.all,
    onError: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["dedicationFavorited"] });
    },
    onMutate: refuseConflictingWrite,
    onSuccess: (book) => {
      const isOnlyWrite = pendingBookWrites(queryClient, { bookId: book.id }).length === 1;
      if (isOnlyWrite) writeDedicationListRow(queryClient, book);
      void bookChangeEffects.bookSaved(queryClient, {
        bookId: book.id,
        change: "dedicationFavorited",
      });
    },
  });
}

function writeDedicationListRow(queryClient: QueryClient, book: BookView): void {
  const replace = (item: BookView) => (item.id === book.id ? book : item);

  queryClient.setQueriesData<InfiniteData<DedicationsPage>>(
    { queryKey: dedicationKeys.lists },
    (data) =>
      data === undefined
        ? data
        : {
            ...data,
            pages: data.pages.map((page) => ({ ...page, items: page.items.map(replace) })),
          },
  );
}
