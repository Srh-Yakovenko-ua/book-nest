import type { SeriesDeletionResult, SeriesDetailsView } from "@app/shared";

import { SeriesDetailsViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { seriesControllerRestore } from "@/shared/api/generated/endpoints/series/series";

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
      void bookChangeEffects.booksChanged(queryClient, { changes: ["seriesRestored"] });
    },
  });
}
