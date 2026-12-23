import type { BookView } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";

import type { BookChange } from "./book-change-families";

import { bookChangeEffects } from "./book-change-effects";

type SavedBookChange = Extract<BookChange, "loanChanged" | "readingChanged" | "statusChanged">;

export function useBookMutationSync(change: SavedBookChange = "statusChanged") {
  const queryClient = useQueryClient();

  return (book: Pick<BookView, "id">) => {
    void bookChangeEffects.bookSaved(queryClient, { bookId: book.id, change });
  };
}

export function useBookWriteFailure(change: SavedBookChange = "statusChanged") {
  const queryClient = useQueryClient();

  return ({ error, id }: { error: unknown; id: string }) => {
    if (classifyMutationError(error).kind === "unknown") {
      void bookChangeEffects.booksChanged(queryClient, { changes: [change] });
      return;
    }
    void bookChangeEffects.bookWriteFailed(queryClient, { bookId: id });
  };
}
