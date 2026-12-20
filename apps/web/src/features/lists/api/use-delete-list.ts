import type { ListDeletionResult } from "@app/shared";

import { ListDeletionResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { classifyMutationError } from "@/lib/api-errors";
import { matchesApiRoot } from "@/lib/query-keys";
import { listsControllerDelete } from "@/shared/api/generated/endpoints/lists/lists";

import { listKeys } from "./list-keys";

export function useDeleteList() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (listId: string): Promise<ListDeletionResult> =>
      ListDeletionResultSchema.parse(await listsControllerDelete(listId)),
    onError: (error) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void queryClient.invalidateQueries({ queryKey: listKeys.root });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
    onSuccess: (_result, listId) => {
      void bookChangeEffects.listRemoved(queryClient, listId);
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}
