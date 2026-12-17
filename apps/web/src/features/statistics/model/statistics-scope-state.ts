import type { ContentQuerySource } from "@/lib/content-state";

import { resolveContentState, toContentRequest } from "@/lib/content-state";

export type StatisticsQueryLike<TData> = ContentQuerySource & {
  data: TData | undefined;
  refetch: () => unknown;
};

export type StatisticsScopeState<TData> = {
  data: TData | undefined;
  isInitialError: boolean;
  isLoading: boolean;
  isRefetchError: boolean;
  isRefreshing: boolean;
  isUpdating: boolean;
  retry: () => void;
};

export function toStatisticsScopeState<TData>({
  hasContent = () => true,
  query,
}: {
  hasContent?: (data: TData) => boolean;
  query: StatisticsQueryLike<TData>;
}): StatisticsScopeState<TData> {
  const { activity, base } = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: false },
    loadedCount: shownCountOf({ data: query.data, hasContent }),
    prerequisite: "pending",
    request: toContentRequest(query),
  });
  const isLoading = base.kind === "loading";

  return {
    data: isLoading ? undefined : query.data,
    isInitialError: base.kind === "error",
    isLoading,
    isRefetchError: activity.refetchFailed,
    isRefreshing: activity.update === "refreshing",
    isUpdating: activity.update === "updating-criteria",
    retry: () => void query.refetch(),
  };
}

function shownCountOf<TData>({
  data,
  hasContent,
}: {
  data: TData | undefined;
  hasContent: (data: TData) => boolean;
}): number | undefined {
  if (data === undefined) return undefined;
  return hasContent(data) ? 1 : 0;
}
