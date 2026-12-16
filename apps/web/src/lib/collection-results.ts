export type CollectionLoadingAnnouncer = "content" | "toolbar";

export type CollectionResultsStatusKind = "error" | "loading" | "ready" | "refreshing" | "updating";

type CollectionQueryFlags = {
  isError: boolean;
  isFetching: boolean;
  isFetchingNextPage?: boolean;
  isPending: boolean;
  isPlaceholderData: boolean;
};

export function collectionResultsStatus({
  isError,
  isFetching,
  isFetchingNextPage = false,
  isPending,
  isPlaceholderData,
}: CollectionQueryFlags): CollectionResultsStatusKind {
  if (isPending) return "loading";
  if (isError) return "error";
  if (isPlaceholderData) return "updating";
  if (isFetching && !isFetchingNextPage) return "refreshing";
  return "ready";
}
