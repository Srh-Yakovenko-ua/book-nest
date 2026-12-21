import type { BookView, BulkActionItemResult, BulkActionResult, Nullable } from "@app/shared";

import type { ListDraft } from "./book-organization-fields";

export type BulkItemCounts = {
  alreadyAsRequested: number;
  failed: number;
  skipped: number;
  succeeded: number;
  total: number;
  unknown: number;
};

export type BulkItemsReport = {
  counts: BulkItemCounts;
  failedIds: string[];
  settledIds: string[];
};

export type IsAsRequested = (book: BookView) => boolean;

export const bulkAsRequested = {
  favorite:
    (isFavorite: boolean): IsAsRequested =>
    (book) =>
      book.isFavorite === isFavorite,
  listed:
    ({ listIds, newLists }: { listIds: string[]; newLists: ListDraft[] }): IsAsRequested =>
    ({ lists }) =>
      listIds.every((listId) => lists.some(({ id }) => id === listId)) &&
      newLists.every((draft) => lists.some(({ name }) => name === draft.name)),
  ownership:
    (ownershipStatus: BookView["ownershipStatus"]): IsAsRequested =>
    (book) =>
      book.ownershipStatus === ownershipStatus,
  queued: (book: BookView) => book.isInReadingQueue,
  readingStatus:
    (readingStatus: BookView["readingStatus"]): IsAsRequested =>
    (book) =>
      book.readingStatus === readingStatus,
  tagged:
    (tagNames: string[]): IsAsRequested =>
    ({ tags }) =>
      tagNames.every((tagName) => tags.some(({ name }) => name === tagName)),
} as const;

export function bulkItemsReport({
  bookIds,
  result,
}: {
  bookIds: readonly string[];
  result: BulkActionResult;
}): Nullable<BulkItemsReport> {
  if (result.items === undefined) return null;
  const itemByBookId = new Map(result.items.map((item) => [item.bookId, item]));
  const requested = uniqueIds(bookIds).map((bookId) => ({
    bookId,
    item: itemByBookId.get(bookId),
  }));
  const idsWith = (matches: (item: BulkActionItemResult | undefined) => boolean) =>
    requested.filter(({ item }) => matches(item)).map(({ bookId }) => bookId);

  const succeededIds = idsWith((item) => item?.outcome === "succeeded");
  const failedIds = idsWith((item) => item?.outcome === "failed");
  const skippedIds = idsWith((item) => item?.outcome === "skipped");
  const unavailableIds = idsWith((item) => item?.reasonCode === "unavailable");

  return {
    counts: {
      alreadyAsRequested: 0,
      failed: failedIds.length,
      skipped: skippedIds.length,
      succeeded: succeededIds.length,
      total: requested.length,
      unknown: requested.length - succeededIds.length - failedIds.length - skippedIds.length,
    },
    failedIds: failedIds.filter((bookId) => !unavailableIds.includes(bookId)),
    settledIds: uniqueIds([...succeededIds, ...unavailableIds]),
  };
}

export function unconfirmedBulkReport({
  asRequestedIds,
  bookIds,
}: {
  asRequestedIds: readonly string[];
  bookIds: readonly string[];
}): BulkItemsReport {
  const requestedIds = uniqueIds(bookIds);
  const settledIds = requestedIds.filter((bookId) => asRequestedIds.includes(bookId));
  return {
    counts: {
      alreadyAsRequested: settledIds.length,
      failed: 0,
      skipped: 0,
      succeeded: 0,
      total: requestedIds.length,
      unknown: requestedIds.length - settledIds.length,
    },
    failedIds: [],
    settledIds,
  };
}

export function unconfirmedBulkResult(bookIds: readonly string[]): BulkActionResult {
  return {
    affected: 0,
    items: uniqueIds(bookIds).map((bookId): BulkActionItemResult => ({
      bookId,
      outcome: "unknown",
    })),
  };
}

function uniqueIds(bookIds: readonly string[]): string[] {
  return [...new Set(bookIds)];
}
