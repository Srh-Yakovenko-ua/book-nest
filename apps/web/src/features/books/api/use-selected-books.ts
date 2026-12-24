import type { BookView } from "@app/shared";

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";

import type { ExactBookRead } from "./read-books-exactly";

import { bookKeys } from "./book-keys";
import { EXACT_READS, readBooksExactly } from "./read-books-exactly";

export type SelectedBooksRead = {
  books: ReadonlyMap<string, BookView>;
  failedIds: ReadonlySet<string>;
  hasMore: boolean;
  isLoading: boolean;
  loadMore: () => void;
  missingIds: readonly string[];
};

export function useSelectedBooks(bookIds: readonly string[]): SelectedBooksRead {
  const queryClient = useQueryClient();
  const { data, fetchNextPage, hasNextPage, isFetching } = useInfiniteQuery({
    enabled: bookIds.length > 0,
    gcTime: 0,
    getNextPageParam: (_page, _pages, offset) => {
      const next = offset + EXACT_READS.roundMax;
      return next < bookIds.length ? next : undefined;
    },
    initialPageParam: 0,
    queryFn: ({ pageParam }: { pageParam: number }): Promise<ExactBookRead[]> =>
      readBooksExactly({ bookIds: bookIds.slice(pageParam), queryClient }),
    queryKey: bookKeys.selected(bookIds),
    refetchOnWindowFocus: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const reads = data?.pages.flat() ?? [];

  return {
    books: new Map(
      reads.flatMap((read) => (read.kind === "found" ? [[read.id, read.book] as const] : [])),
    ),
    failedIds: new Set(reads.flatMap((read) => (read.kind === "failed" ? [read.id] : []))),
    hasMore: hasNextPage && !isFetching,
    isLoading: isFetching,
    loadMore: () => void fetchNextPage(),
    missingIds: reads.flatMap((read) => (read.kind === "missing" ? [read.id] : [])),
  };
}
