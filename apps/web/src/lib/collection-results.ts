import type { ContentActivity, ResolvedContentState } from "@/lib/content-state";

import { assertNever } from "@/lib/assert-never";

export type CollectionLoadingAnnouncer = "content" | "toolbar";

export type CollectionResultsStatusKind =
  "error" | "loading" | "paused" | "ready" | "refreshing" | "updating";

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

export function contentResultsStatus({
  activity,
  base,
}: ResolvedContentState): CollectionResultsStatusKind {
  switch (base.kind) {
    case "empty":
    case "ready":
      return activityResultsStatus(activity);
    case "error":
    case "restricted":
    case "unavailable":
      return "error";
    case "loading":
      if (base.paused) return "paused";
      return base.reason === "criteria" ? "updating" : "loading";
    default:
      return assertNever(base);
  }
}

function activityResultsStatus({
  paused,
  refetchFailed,
  update,
}: ContentActivity): CollectionResultsStatusKind {
  if (update === "updating-criteria") return paused ? "paused" : "updating";
  if (refetchFailed) return "ready";
  if (update === "refreshing") return "refreshing";
  return "ready";
}
