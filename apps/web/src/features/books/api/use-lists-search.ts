import type { Nullable } from "@app/shared";
import type { z } from "zod";

import { CustomListDetailSchema, PaginatedCustomListsSchema } from "@app/shared";
import { keepPreviousData, useInfiniteQuery, useQueries } from "@tanstack/react-query";

import { listKeys } from "@/features/lists/api/list-keys";
import {
  listDetailsControllerDetail,
  listsControllerSearch,
} from "@/shared/api/generated/endpoints/lists/lists";

type ListsSearchPage = z.infer<typeof PaginatedCustomListsSchema>;

const LISTS_SEARCH_PAGE_SIZE = 50;

export function useListNames(ids: readonly string[]): ReadonlyMap<string, Nullable<string>> {
  const queries = useQueries({
    queries: ids.map((id) => ({
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<string> => {
        const response = await listDetailsControllerDetail(id, { pageSize: 1 }, { signal });
        return CustomListDetailSchema.parse(response).name;
      },
      queryKey: listKeys.name(id),
    })),
  });

  return new Map(
    queries.flatMap(({ data, isError }, index) => {
      const id = ids[index];
      if (id === undefined || (data === undefined && !isError)) return [];
      return [[id, data ?? null] as const];
    }),
  );
}

export function useListsSearch(search: string) {
  const trimmed = search.trim();

  return useInfiniteQuery({
    getNextPageParam: (lastPage: ListsSearchPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam, signal }): Promise<ListsSearchPage> => {
      const response = await listsControllerSearch(
        {
          pageNumber: pageParam,
          pageSize: LISTS_SEARCH_PAGE_SIZE,
          search: trimmed.length > 0 ? trimmed : undefined,
        },
        { signal },
      );
      return PaginatedCustomListsSchema.parse(response);
    },
    queryKey: listKeys.search(trimmed),
    select: (data) => data.pages.flatMap((page) => page.items),
  });
}
