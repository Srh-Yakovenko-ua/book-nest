import type { SeriesView, UpdateSeriesInput } from "@app/shared";

import { SeriesViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { UpdateSeriesInputDto } from "@/shared/api/generated/model";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { seriesControllerUpdate } from "@/shared/api/generated/endpoints/series/series";

import { seriesWriteKeys } from "./series-keys";

export function useRefreshChangedSeries() {
  const queryClient = useQueryClient();

  return () => {
    void bookChangeEffects.booksChanged(queryClient, { changes: ["seriesChanged"] });
  };
}

export function useUpdateSeries(id: string) {
  const refreshChangedSeries = useRefreshChangedSeries();

  return useMutation({
    mutationFn: async (input: UpdateSeriesInput): Promise<SeriesView> => {
      const response = await seriesControllerUpdate(id, input as UpdateSeriesInputDto);
      return SeriesViewSchema.parse(response);
    },
    mutationKey: seriesWriteKeys.one(id),
    onSuccess: refreshChangedSeries,
  });
}
