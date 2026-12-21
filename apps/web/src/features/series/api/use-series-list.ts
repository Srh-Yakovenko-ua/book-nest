import { LIST_PAGE_SIZE_MAX, PaginatedSeriesSchema } from "@app/shared";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { z } from "zod";

import type { SeriesControllerSearchParams } from "@/shared/api/generated/model";

import { seriesControllerSearch } from "@/shared/api/generated/endpoints/series/series";

import { seriesKeys, type SeriesListParams } from "./series-keys";

export type SeriesPage = z.infer<typeof PaginatedSeriesSchema>;

export function useSeriesList(params: SeriesControllerSearchParams = {}) {
  const listParams: SeriesListParams = { ...params, pageSize: LIST_PAGE_SIZE_MAX };

  const query = useInfiniteQuery({
    getNextPageParam: (lastPage: SeriesPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam, signal }): Promise<SeriesPage> => {
      const response = await seriesControllerSearch(
        { ...listParams, pageNumber: pageParam },
        { signal },
      );
      return PaginatedSeriesSchema.parse(response);
    },
    queryKey: seriesKeys.list(listParams),
  });

  const { data, fetchNextPage, hasNextPage, isFetching, isFetchNextPageError } = query;
  const loadedPageCount = data?.pages.length ?? 0;

  useEffect(() => {
    if (hasNextPage && !isFetching && !isFetchNextPageError) {
      void fetchNextPage();
    }
  }, [fetchNextPage, hasNextPage, isFetching, isFetchNextPageError, loadedPageCount]);

  return query;
}
