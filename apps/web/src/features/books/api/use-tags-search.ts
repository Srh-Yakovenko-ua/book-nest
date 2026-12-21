import type { z } from "zod";

import { PaginatedTagsSchema, type TagColor, type TagView } from "@app/shared";
import {
  type InfiniteData,
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { tagsKeys } from "@/features/tags/api/tags-keys";
import { canonicalIdSet } from "@/lib/query-keys";
import { tagsControllerSearch } from "@/shared/api/generated/endpoints/tags/tags";

type TagsSearchPage = z.infer<typeof PaginatedTagsSchema>;

const TAGS_SEARCH_PAGE_SIZE = 20;
const SELECTED_TAGS_MAX = 100;

export function useSearchedTagColors(): ReadonlyMap<string, TagColor> {
  const queryClient = useQueryClient();
  const searches = queryClient.getQueriesData<InfiniteData<TagsSearchPage>>({
    queryKey: tagsKeys.pickers,
  });

  return new Map(
    searches.flatMap(([, data]) =>
      (data?.pages ?? []).flatMap((page) =>
        page.items.map((tag) => [tag.name.toLowerCase(), tag.color] as const),
      ),
    ),
  );
}

export function useSelectedTagsLookup(ids: readonly string[]): {
  isPending: boolean;
  tags: ReadonlyMap<string, TagView>;
} {
  const queryClient = useQueryClient();
  const requestedIds = canonicalIdSet(ids).slice(0, SELECTED_TAGS_MAX);
  const selected = useQuery({
    enabled: requestedIds.length > 0,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<TagView[]> => {
      const response = await tagsControllerSearch(
        {
          ids: requestedIds,
          pageSize: requestedIds.length,
        },
        { signal },
      );
      return PaginatedTagsSchema.parse(response).items;
    },
    queryKey: tagsKeys.selected(requestedIds),
  });
  const searched = queryClient
    .getQueriesData<InfiniteData<TagsSearchPage>>({ queryKey: tagsKeys.pickers })
    .flatMap(([, data]) => (data?.pages ?? []).flatMap((page) => page.items));

  return {
    isPending: requestedIds.length > 0 && (selected.isPending || selected.isPlaceholderData),
    tags: new Map([...searched, ...(selected.data ?? [])].map((tag) => [tag.id, tag] as const)),
  };
}

export function useTagsSearch(search: string) {
  const trimmed = search.trim();

  return useInfiniteQuery({
    getNextPageParam: (lastPage: TagsSearchPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam, signal }): Promise<TagsSearchPage> => {
      const response = await tagsControllerSearch(
        {
          pageNumber: pageParam,
          pageSize: TAGS_SEARCH_PAGE_SIZE,
          search: trimmed.length > 0 ? trimmed : undefined,
        },
        { signal },
      );
      return PaginatedTagsSchema.parse(response);
    },
    queryKey: tagsKeys.picker(trimmed),
    select: (data) => data.pages.flatMap((page) => page.items),
  });
}
