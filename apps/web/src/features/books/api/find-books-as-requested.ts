import type { BookView } from "@app/shared";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";

import type { IsAsRequested } from "../model/bulk-result";

import { bookQueryOptions } from "./use-book";

const EXACT_READS_MAX = 24;

export async function findBooksAsRequested<Page>({
  bookIds,
  booksOf,
  isAsRequested,
  queryClient,
  queryKey,
}: {
  bookIds: readonly string[];
  booksOf: (page: Page) => readonly BookView[];
  isAsRequested: IsAsRequested;
  queryClient: QueryClient;
  queryKey: QueryKey;
}): Promise<string[]> {
  await queryClient.refetchQueries(
    { queryKey, type: "active" },
    { cancelRefetch: false, throwOnError: true },
  );

  const listedBooks = queryClient
    .getQueriesData<InfiniteData<Page>>({
      predicate: ({ state }) => !state.isInvalidated,
      queryKey,
      type: "active",
    })
    .flatMap(([, data]) => data?.pages.flatMap(booksOf) ?? []);
  const listedIds = new Set(listedBooks.map(({ id }) => id));
  const unlistedIds = bookIds.filter((bookId) => !listedIds.has(bookId));
  const unlistedBooks = await readBooks({ bookIds: unlistedIds, queryClient });

  const asRequestedIds = new Set(
    [...listedBooks, ...unlistedBooks].filter(isAsRequested).map(({ id }) => id),
  );
  return bookIds.filter((bookId) => asRequestedIds.has(bookId));
}

async function readBooks({
  bookIds,
  queryClient,
}: {
  bookIds: readonly string[];
  queryClient: QueryClient;
}): Promise<BookView[]> {
  const reads = await Promise.allSettled(
    bookIds
      .slice(0, EXACT_READS_MAX)
      .map((bookId) => queryClient.fetchQuery({ ...bookQueryOptions(bookId), staleTime: 0 })),
  );
  return reads.flatMap((read) => (read.status === "fulfilled" ? [read.value] : []));
}
