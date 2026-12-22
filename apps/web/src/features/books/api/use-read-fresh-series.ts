import { type SeriesDetailsView, SeriesDetailsViewSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import { seriesKeys } from "@/features/series/api/series-keys";
import { seriesControllerGetById } from "@/shared/api/generated/endpoints/series/series";

export function useReadFreshSeries() {
  const queryClient = useQueryClient();

  return (id: string): Promise<SeriesDetailsView> =>
    queryClient.fetchQuery({
      queryFn: async ({ signal }): Promise<SeriesDetailsView> =>
        SeriesDetailsViewSchema.parse(await seriesControllerGetById(id, { signal })),
      queryKey: seriesKeys.detail(id),
      staleTime: 0,
    });
}
