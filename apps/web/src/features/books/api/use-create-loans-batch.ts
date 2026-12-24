import type { CreateLoansBatchInput, CreateLoansBatchResult } from "@app/shared";

import { CreateLoansBatchResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookLoanBatchControllerCreateLoans } from "@/shared/api/generated/endpoints/books/books";

import { bookChangeEffects } from "./book-change-effects";
import { BULK_WRITE, refuseConflictingWrite } from "./book-write-conflicts";
import { bookWriteKeys } from "./book-write-keys";

export function useCreateLoansBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async (input: CreateLoansBatchInput): Promise<CreateLoansBatchResult> =>
      CreateLoansBatchResultSchema.parse(await bookLoanBatchControllerCreateLoans(input)),
    mutationKey: bookWriteKeys.all,
    onMutate: refuseConflictingWrite,
    onSuccess: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["loanChanged"] });
    },
  });
}
