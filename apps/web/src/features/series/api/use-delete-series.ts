import type { SeriesDeletionResult } from "@app/shared";

import { SeriesDeletionResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { classifyMutationError } from "@/lib/api-errors";
import { seriesControllerDelete } from "@/shared/api/generated/endpoints/series/series";

import { seriesWriteKeys } from "./series-keys";

export function useDeleteSeries(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<SeriesDeletionResult> =>
      SeriesDeletionResultSchema.parse(await seriesControllerDelete(id)),
    mutationKey: seriesWriteKeys.one(id),
    onError: (error) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["seriesRemoved"] });
    },
    onSuccess: () => {
      void bookChangeEffects.seriesRemoved(queryClient, id);
    },
  });
}
