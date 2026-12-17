import type { GenreStatsView } from "@app/shared";

import type { ContentQuerySource, ResolvedContentState } from "@/lib/content-state";

import { countEvidence, resolveContentState, toContentRequest } from "@/lib/content-state";

export type GenresListSnapshot = ContentQuerySource & {
  data: undefined | { pages: { items: GenreStatsView[] }[] };
};

export type GenresListState = ResolvedContentState & { genres: GenreStatsView[] };

type GenresListStateInput = {
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  list: GenresListSnapshot;
  usedGenresCount: number | undefined;
};

export function genresListState({
  hasActiveFilters,
  hasActiveSearch,
  list,
  usedGenresCount,
}: GenresListStateInput): GenresListState {
  const genres = list.data?.pages.flatMap((page) => page.items) ?? [];
  const state = resolveContentState({
    base: countEvidence(usedGenresCount),
    criteria: { hasFilters: hasActiveFilters, hasSearch: hasActiveSearch },
    loadedCount: list.data === undefined ? undefined : genres.length,
    pageCount: list.data?.pages.length,
    request: toContentRequest(list),
  });

  return { ...state, genres };
}
