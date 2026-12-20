import type { SeriesDeletionResult, SeriesDetailsView } from "@app/shared";

import { SeriesDetailsViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { matchesApiRoot } from "@/lib/query-keys";
import { seriesControllerRestore } from "@/shared/api/generated/endpoints/series/series";

import { seriesKeys } from "./series-keys";

export function useRestoreSeries() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      deletedAt,
      seriesId,
    }: Pick<SeriesDeletionResult, "deletedAt" | "seriesId">): Promise<SeriesDetailsView> =>
      SeriesDetailsViewSchema.parse(
        await seriesControllerRestore(seriesId, { expectedDeletedAt: deletedAt }),
      ),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: seriesKeys.root });
      void bookChangeEffects.booksChanged(queryClient, { changes: ["seriesChanged"] });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}
