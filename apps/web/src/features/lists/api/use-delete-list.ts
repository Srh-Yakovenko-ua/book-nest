import type { ListDeletionResult } from "@app/shared";

import { ListDeletionResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { classifyMutationError } from "@/lib/api-errors";
import { listsControllerDelete } from "@/shared/api/generated/endpoints/lists/lists";

export function useDeleteList() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (listId: string): Promise<ListDeletionResult> =>
      ListDeletionResultSchema.parse(await listsControllerDelete(listId)),
    onError: (error) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["listRemoved"] });
    },
    onSuccess: (_result, listId) => {
      void bookChangeEffects.listRemoved(queryClient, listId);
    },
  });
}
