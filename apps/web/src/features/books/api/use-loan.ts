import type { BookView, CreateLoanInput } from "@app/shared";

import { BookViewSchema } from "@app/shared";
import { useMutation } from "@tanstack/react-query";

import { bookLoanControllerCreateLoan } from "@/shared/api/generated/endpoints/books/books";

import { refuseConflictingWrite } from "./book-write-conflicts";
import { bookWriteKeys } from "./book-write-keys";
import { useBookMutationSync, useBookWriteFailure } from "./use-book-mutation-sync";

export function useCreateLoan() {
  const syncBook = useBookMutationSync("loanChanged");
  const bookWriteFailed = useBookWriteFailure("loanChanged");

  return useMutation({
    mutationFn: async (input: { id: string; payload: CreateLoanInput }): Promise<BookView> =>
      BookViewSchema.parse(await bookLoanControllerCreateLoan(input.id, input.payload)),
    mutationKey: bookWriteKeys.all,
    onError: (error, { id }) => bookWriteFailed({ error, id }),
    onMutate: refuseConflictingWrite,
    onSuccess: (book) => {
      syncBook(book);
    },
  });
}
