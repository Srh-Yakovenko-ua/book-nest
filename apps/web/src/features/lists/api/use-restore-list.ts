import type { CustomListCard, ListDeletionResult } from "@app/shared";

import { CustomListCardSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { matchesApiRoot } from "@/lib/query-keys";
import { listsControllerRestore } from "@/shared/api/generated/endpoints/lists/lists";

export function useRestoreList() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      deletedAt,
      listId,
    }: Pick<ListDeletionResult, "deletedAt" | "listId">): Promise<CustomListCard> =>
      CustomListCardSchema.parse(
        await listsControllerRestore(listId, { expectedDeletedAt: deletedAt }),
      ),
    onSettled: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["listed"] });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}
