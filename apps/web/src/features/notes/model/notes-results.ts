import type { Nullable } from "@app/shared";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { collectionResultsStatus } from "@/lib/collection-results";

export type NotesResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
};

type NotesResultsInput = {
  baseTotal: Nullable<number> | undefined;
  hasCriteria: boolean;
  list: NotesResultsList;
};

type NotesResultsList = {
  data: undefined | { pages: { items: readonly unknown[]; totalCount: number }[] };
  isError: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isPending: boolean;
  isPlaceholderData: boolean;
};

export function notesResults({ baseTotal, hasCriteria, list }: NotesResultsInput): NotesResults {
  const pages = list.data?.pages;

  return {
    counts: {
      baseTotal: baseTotal ?? undefined,
      filteredTotal: pages?.[0]?.totalCount,
      loadedCount: pages?.reduce((count, page) => count + page.items.length, 0),
    },
    hasCriteria,
    status: collectionResultsStatus(list),
  };
}
