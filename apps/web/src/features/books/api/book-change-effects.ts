import type { BookDetailsView, BookView, ReadingQueueView } from "@app/shared";
import type { Mutation, QueryClient } from "@tanstack/react-query";

import type { QueryKeyMatcher } from "@/lib/query-keys";

import { characterKeys } from "@/features/characters/api/character-keys";
import { listKeys } from "@/features/lists/api/list-keys";
import { notesKeys } from "@/features/notes/api/notes-keys";
import { goalKeys } from "@/features/reading-goals/api/goal-keys";
import { seriesKeys } from "@/features/series/api/series-keys";
import { matchesAnyKeyPrefix, retireQueries } from "@/lib/query-keys";

import type { BookChange } from "./book-change-families";

import {
  BOOK_CHANGE_EFFECTS,
  BOOK_KEY_FAMILIES,
  READER_POSITION_CHANGES,
  READER_POSITION_VIEWS,
  READER_WINDOW_CHANGES,
  READER_WINDOW_VIEWS,
} from "./book-change-families";
import { bookKeys, matchesBookDeletePreview, matchesBookDetail } from "./book-keys";
import { pendingBookWrites } from "./book-write-keys";
import {
  matchesReadingQueueKey,
  matchesUnfilteredReadingQueueKey,
  readingQueueKeys,
} from "./reading-queue-keys";
import { pendingQueueWrites } from "./reading-queue-write-keys";

const matchesReadingQueueView = matchesAnyKeyPrefix(readingQueueKeys.queue());

function bookSaved(
  queryClient: QueryClient,
  { book, change }: { book: BookView; change: BookChange },
): Promise<void> {
  const matchesSavedDetail = matchesBookDetail(book.id);
  const writes = pendingBookWrites(queryClient, { bookId: book.id });
  void queryClient.cancelQueries({ predicate: matchesSavedDetail });

  if (writes.length > 1) {
    void queryClient.invalidateQueries({ predicate: matchesSavedDetail, refetchType: "none" });
    return booksChanged(queryClient, { changes: [change], keep: [matchesSavedDetail] });
  }

  writeSavedDetail(queryClient, { book, write: writes[0] });
  return booksChanged(queryClient, { changes: [change] });
}

async function booksChanged(
  queryClient: QueryClient,
  { changes, keep = [] }: { changes: readonly BookChange[]; keep?: readonly QueryKeyMatcher[] },
): Promise<void> {
  const families = new Set(changes.flatMap((change) => BOOK_CHANGE_EFFECTS[change]));
  const matchesFamily = matchesAny([...families].map((family) => BOOK_KEY_FAMILIES[family]));
  const matchesKept = matchesAny(keep);
  const matchesWithdrawn = matchesAny(withdrawnReaderViews(changes));

  void queryClient.cancelQueries({
    fetchStatus: "fetching",
    predicate: (query) =>
      query.state.data === undefined && matchesFamily(query) && !matchesKept(query),
    type: "active",
  });
  await Promise.all([
    queryClient.resetQueries({
      predicate: (query) => matchesWithdrawn(query) && !matchesKept(query),
    }),
    queryClient.invalidateQueries({
      predicate: (query) => matchesFamily(query) && !matchesKept(query) && !matchesWithdrawn(query),
    }),
  ]);
}

function booksRemoved(queryClient: QueryClient, ids: readonly string[]): Promise<void> {
  const removedBookViews = matchesAnyKeyPrefix(
    ...ids.flatMap((id) => [
      bookKeys.detail(id),
      bookKeys.readingHistoryScope(id),
      characterKeys.bookRosterScope(id),
      characterKeys.bookSummaryScope(id),
      characterKeys.suggestionsScope(id),
      notesKeys.byBook(id),
    ]),
  );
  retireQueries(queryClient, removedBookViews);

  return booksChanged(queryClient, {
    changes: ["removed"],
    keep: [removedBookViews, matchesBookDeletePreview(ids)],
  });
}

function bookWriteFailed(queryClient: QueryClient, { bookId }: { bookId: string }): Promise<void> {
  if (pendingBookWrites(queryClient, { bookId }).length > 1) return Promise.resolve();
  return refetchLeftStale(queryClient, matchesBookDetail(bookId));
}

function listRemoved(queryClient: QueryClient, listId: string): Promise<void> {
  const deletedListViews = matchesAnyKeyPrefix(
    listKeys.detail(listId),
    listKeys.overview(listId),
    listKeys.facets(listId),
    listKeys.related(listId),
    goalKeys.forList(listId),
  );
  retireQueries(queryClient, deletedListViews);

  return booksChanged(queryClient, {
    changes: ["listRemoved"],
    keep: [deletedListViews, matchesAnyKeyPrefix(listKeys.deletionPreview(listId))],
  });
}

function matchesAny(matchers: readonly QueryKeyMatcher[]): QueryKeyMatcher {
  return (query) => matchers.some((matches) => matches(query));
}

function queueSupersededSince(queryClient: QueryClient, write: Mutation | undefined): boolean {
  return queryClient
    .getQueryCache()
    .findAll({ predicate: matchesUnfilteredReadingQueueKey })
    .some(
      ({ state }) =>
        state.data !== undefined &&
        (state.isInvalidated ||
          (write !== undefined && state.dataUpdatedAt > write.state.submittedAt)),
    );
}

function queueWriteFailed(queryClient: QueryClient): Promise<void> {
  if (pendingQueueWrites(queryClient).length > 1) return Promise.resolve();
  return refetchLeftStale(queryClient, matchesReadingQueueView);
}

function readingQueueChanged(
  queryClient: QueryClient,
  { change, view }: { change: BookChange; view?: ReadingQueueView },
): Promise<void> {
  const writes = pendingQueueWrites(queryClient);
  void queryClient.cancelQueries({ predicate: matchesReadingQueueKey });

  if (writes.length > 1) {
    void queryClient.invalidateQueries({ predicate: matchesReadingQueueView, refetchType: "none" });
    return booksChanged(queryClient, { changes: [change], keep: [matchesReadingQueueView] });
  }
  if (view === undefined || queueSupersededSince(queryClient, writes[0])) {
    return booksChanged(queryClient, { changes: [change] });
  }

  queryClient.setQueryData<ReadingQueueView>(readingQueueKeys.queue(), view);
  queryClient.setQueriesData<ReadingQueueView>(
    { predicate: matchesUnfilteredReadingQueueKey },
    view,
  );

  return booksChanged(queryClient, {
    changes: [change],
    keep: [matchesUnfilteredReadingQueueKey],
  });
}

function refetchLeftStale(queryClient: QueryClient, matches: QueryKeyMatcher): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) =>
      matches(query) && query.state.isInvalidated && query.state.fetchStatus === "idle",
  });
}

function seriesOrderChanged(queryClient: QueryClient): Promise<void> {
  const seriesOrderViews = [
    matchesAnyKeyPrefix(readingQueueKeys.seriesOrderIssues.all),
    BOOK_KEY_FAMILIES.home,
  ];

  return queryClient.invalidateQueries({ predicate: matchesAny(seriesOrderViews) });
}

function seriesRemoved(queryClient: QueryClient, seriesId: string): Promise<void> {
  const deletedSeriesViews = matchesAnyKeyPrefix(
    seriesKeys.detail(seriesId),
    seriesKeys.charactersScope(seriesId),
    seriesKeys.defaultReadingContext(seriesId),
    seriesKeys.orderCheckPreference(seriesId),
    notesKeys.bySeries(seriesId),
  );
  retireQueries(queryClient, deletedSeriesViews);

  return booksChanged(queryClient, { changes: ["seriesRemoved"], keep: [deletedSeriesViews] });
}

function withdrawnReaderViews(changes: readonly BookChange[]): readonly QueryKeyMatcher[] {
  return [
    ...(changes.some((change) => READER_POSITION_CHANGES.has(change)) ? READER_POSITION_VIEWS : []),
    ...(changes.some((change) => READER_WINDOW_CHANGES.has(change)) ? READER_WINDOW_VIEWS : []),
  ];
}

function writeSavedDetail(
  queryClient: QueryClient,
  { book, write }: { book: BookView; write: Mutation | undefined },
): void {
  const detailKey = bookKeys.detail(book.id);
  const detail = queryClient.getQueryState<BookDetailsView>(detailKey);
  if (detail?.data === undefined || detail.isInvalidated) return;
  if (write !== undefined && detail.dataUpdatedAt > write.state.submittedAt) return;

  queryClient.setQueryData<BookDetailsView>(detailKey, {
    ...book,
    notesCount: detail.data.notesCount,
    quotesCount: detail.data.quotesCount,
  });
}

export const bookChangeEffects = {
  bookSaved,
  booksChanged,
  booksRemoved,
  bookWriteFailed,
  listRemoved,
  queueWriteFailed,
  readingQueueChanged,
  seriesOrderChanged,
  seriesRemoved,
};
