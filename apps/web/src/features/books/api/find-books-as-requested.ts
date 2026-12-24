import type { BookView } from "@app/shared";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";

import { unknownResult } from "@/components/bulk-selection/operation-model";

import type { IsAsRequested } from "../model/bulk-result";
import type { ExactBookRead } from "./read-books-exactly";

import { readBooksExactly } from "./read-books-exactly";

type BooksReadBack<Page> = {
  bookIds: readonly string[];
  booksOf: (page: Page) => readonly BookView[];
  isAsRequested: IsAsRequested;
  queryClient: QueryClient;
  queryKey: QueryKey;
};

export async function findBooksAsRequested<Page>(request: BooksReadBack<Page>): Promise<string[]> {
  const reads = await readCurrentBooks(request);
  const asRequestedIds = new Set(
    reads.flatMap((read) =>
      read.kind === "found" && request.isAsRequested(read.book) ? [read.id] : [],
    ),
  );
  return request.bookIds.filter((bookId) => asRequestedIds.has(bookId));
}

export async function readBackBooks<Page>({
  missingOutcome,
  ...request
}: BooksReadBack<Page> & { missingOutcome: "already" | "unavailable" }): Promise<BulkItemResult[]> {
  const reads = await readCurrentBooks(request);
  return reads.map((read) => {
    if (read.kind === "missing") {
      return { id: read.id, outcome: missingOutcome, proof: "readback" };
    }
    if (read.kind === "found" && request.isAsRequested(read.book)) {
      return { id: read.id, outcome: "already", proof: "readback" };
    }
    return unknownResult(read.id);
  });
}

async function readCurrentBooks<Page>({
  bookIds,
  booksOf,
  queryClient,
  queryKey,
}: BooksReadBack<Page>): Promise<ExactBookRead[]> {
  await queryClient.refetchQueries(
    { queryKey, type: "active" },
    { cancelRefetch: false, throwOnError: true },
  );

  const requestedIds = new Set(bookIds);
  const listedBooks = new Map(
    queryClient
      .getQueriesData<InfiniteData<Page>>({
        predicate: ({ state }) => !state.isInvalidated,
        queryKey,
        type: "active",
      })
      .flatMap(([, data]) => data?.pages.flatMap(booksOf) ?? [])
      .flatMap((book) => (requestedIds.has(book.id) ? [[book.id, book] as const] : [])),
  );
  const unlistedReads = await readBooksExactly({
    bookIds: bookIds.filter((bookId) => !listedBooks.has(bookId)),
    queryClient,
  });

  return [
    ...[...listedBooks].map(([id, book]): ExactBookRead => ({ book, id, kind: "found" })),
    ...unlistedReads,
  ];
}
