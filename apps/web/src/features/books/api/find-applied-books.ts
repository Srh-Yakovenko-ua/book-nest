import type { BookView } from "@app/shared";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";

import type { IsBulkApplied } from "../model/bulk-result";

export async function findAppliedBooks<Page>({
  bookIds,
  booksOf,
  isApplied,
  queryClient,
  queryKey,
}: {
  bookIds: readonly string[];
  booksOf: (page: Page) => readonly BookView[];
  isApplied: IsBulkApplied;
  queryClient: QueryClient;
  queryKey: QueryKey;
}): Promise<string[]> {
  await queryClient.refetchQueries(
    { queryKey, type: "active" },
    { cancelRefetch: false, throwOnError: true },
  );

  const appliedIds = new Set(
    queryClient
      .getQueriesData<InfiniteData<Page>>({
        predicate: ({ state }) => !state.isInvalidated,
        queryKey,
        type: "active",
      })
      .flatMap(([, data]) => data?.pages.flatMap(booksOf) ?? [])
      .filter(isApplied)
      .map(({ id }) => id),
  );

  return bookIds.filter((bookId) => appliedIds.has(bookId));
}
