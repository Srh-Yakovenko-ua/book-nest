import type { LibraryPublishersSummary, Nullable } from "@app/shared";

import type { ContentQuerySource, ResolvedContentState } from "@/lib/content-state";

import { countEvidence, resolveContentState, toContentRequest } from "@/lib/content-state";

export type PublishersEmptyEntry =
  "addBook" | "addFirstBook" | "error" | "fillMissingPublishers" | "pending";

type ResolvePublishersArchiveStateInput = {
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  list: ContentQuerySource & { data: undefined | { items: readonly unknown[] } };
  publishersCount: number | undefined;
};

type ResolvePublishersEmptyEntryInput = {
  summary: Nullable<
    Pick<LibraryPublishersSummary, "booksWithoutPublisherCount" | "booksWithPublisherCount">
  >;
  summaryFailed: boolean;
};

export function resolvePublishersArchiveState({
  hasActiveFilters,
  hasActiveSearch,
  list,
  publishersCount,
}: ResolvePublishersArchiveStateInput): ResolvedContentState {
  return resolveContentState({
    base: countEvidence(publishersCount),
    criteria: { hasFilters: hasActiveFilters, hasSearch: hasActiveSearch },
    loadedCount: list.data?.items.length,
    request: toContentRequest(list),
  });
}

export function resolvePublishersEmptyEntry({
  summary,
  summaryFailed,
}: ResolvePublishersEmptyEntryInput): PublishersEmptyEntry {
  if (summary === null) return summaryFailed ? "error" : "pending";
  if (summary.booksWithoutPublisherCount + summary.booksWithPublisherCount === 0) {
    return "addFirstBook";
  }
  if (summary.booksWithoutPublisherCount > 0) return "fillMissingPublishers";
  return "addBook";
}
