import type { SeriesDeletionResult } from "@app/shared";

import { SeriesDeletionResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { classifyMutationError } from "@/lib/api-errors";
import { matchesAnyKeyPrefix, matchesApiRoot, retireQueries } from "@/lib/query-keys";
import { seriesControllerDelete } from "@/shared/api/generated/endpoints/series/series";

import { seriesKeys } from "./series-keys";

export function useDeleteSeries(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<SeriesDeletionResult> =>
      SeriesDeletionResultSchema.parse(await seriesControllerDelete(id)),
    onError: (error) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void queryClient.invalidateQueries({ queryKey: seriesKeys.root });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
    onSuccess: () => {
      const deletedSeriesViews = matchesAnyKeyPrefix(
        seriesKeys.detail(id),
        seriesKeys.charactersScope(id),
        seriesKeys.defaultReadingContext(id),
        seriesKeys.orderCheckPreference(id),
      );
      retireQueries(queryClient, deletedSeriesViews);
      void bookChangeEffects.booksChanged(queryClient, {
        changes: ["seriesChanged"],
        keep: [deletedSeriesViews],
      });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}
