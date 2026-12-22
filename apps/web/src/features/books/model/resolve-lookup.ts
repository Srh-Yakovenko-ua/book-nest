import { resolveInfiniteSuggestions } from "@/lib/infinite-suggestions";

export type Lookup = ReturnType<typeof resolveLookup>;

type LookupQuery = Parameters<typeof resolveInfiniteSuggestions<never>>[0]["query"] & {
  isRefetchError: boolean;
};

export function resolveLookup({
  debouncedTerm,
  itemCount,
  query,
  term,
}: {
  debouncedTerm: string;
  itemCount: number;
  query: LookupQuery;
  term: string;
}) {
  const suggestions = resolveInfiniteSuggestions<never>({
    debouncedTerm: debouncedTerm.trim(),
    idle: null,
    itemCount,
    query,
    term: term.trim(),
  });
  const { isLoadMoreError, isStale, status } = suggestions;
  const isRefreshFailed =
    query.isRefetchError && !query.isFetchNextPageError && !isStale && status !== "loading";
  const isAnswered = !isStale && !isRefreshFailed && (status === "empty" || status === "results");

  return {
    ...suggestions,
    hasFailed: isLoadMoreError || isRefreshFailed || (status === "error" && !isStale),
    isEveryMatchLoaded: isAnswered && !query.hasNextPage,
    isRefreshFailed,
    retry: () => {
      if (isRefreshFailed) {
        void query.refetch();
        return;
      }
      suggestions.retry();
    },
  };
}
