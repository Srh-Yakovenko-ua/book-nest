import type { Nullable } from "@app/shared";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";
import type { ResolvedContentState } from "@/lib/content-state";

import { collectionResultsStatus, contentResultsStatus } from "@/lib/collection-results";

export type NotesResults = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  status: CollectionResultsStatusKind;
};

type NotesArchiveResultsInput = Omit<NotesResultsInput, "list"> & {
  content: ResolvedContentState;
  list: Pick<NotesResultsList, "data">;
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

export function notesArchiveResults({
  baseTotal,
  content,
  hasCriteria,
  list,
}: NotesArchiveResultsInput): NotesResults {
  return {
    counts: content.base.kind === "error" ? {} : notesResultCounts({ baseTotal, list }),
    hasCriteria,
    status: contentResultsStatus(content),
  };
}

export function notesResults({ baseTotal, hasCriteria, list }: NotesResultsInput): NotesResults {
  return {
    counts: notesResultCounts({ baseTotal, list }),
    hasCriteria,
    status: collectionResultsStatus(list),
  };
}

function notesResultCounts({
  baseTotal,
  list,
}: Pick<NotesArchiveResultsInput, "baseTotal" | "list">): CollectionResultCounts {
  const pages = list.data?.pages;

  return {
    baseTotal: baseTotal ?? undefined,
    filteredTotal: pages?.[0]?.totalCount,
    loadedCount: pages?.reduce((count, page) => count + page.items.length, 0),
  };
}
