import type { InfiniteData } from "@tanstack/react-query";

import type { ContentQuerySource, ResolvedContentState } from "@/lib/content-state";

import { resolveContentState, toContentRequest } from "@/lib/content-state";

type DetailsListQuery = ContentQuerySource & {
  data: InfiniteData<{ items: readonly unknown[] }> | undefined;
};

export function detailsListState(query: DetailsListQuery): ResolvedContentState {
  const pages = query.data?.pages;

  return resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: false },
    loadedCount: pages?.reduce((count, page) => count + page.items.length, 0),
    pageCount: pages?.length,
    request: toContentRequest(query),
  });
}
