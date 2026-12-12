import type { Nullable } from "@app/shared";

import { warnOnAmbiguousSeriesOrder } from "./series-order-warning.js";
import { resolveAllowedBookIds, resolveDefaultReadingContext } from "./series-representative.js";

export type SeriesReadingContextMember = {
  createdAt: Date;
  id: string;
  partNumber: Nullable<number>;
  readingProgress: Nullable<{ finishedAt: Nullable<Date> }>;
};

export type SeriesWindowMember = SeriesReadingContextMember & {
  seriesId: Nullable<string>;
};

export function collectDefaultAllowedSeriesBookIds(
  members: readonly SeriesWindowMember[],
): Set<string> {
  const booksBySeries = new Map<string, SeriesWindowMember[]>();
  for (const member of members) {
    if (member.seriesId === null) {
      continue;
    }
    const seriesBooks = booksBySeries.get(member.seriesId) ?? [];
    seriesBooks.push(member);
    booksBySeries.set(member.seriesId, seriesBooks);
  }
  const allowed = new Set<string>();
  for (const [seriesId, seriesBooks] of booksBySeries) {
    warnOnAmbiguousSeriesOrder({ seriesBooks, seriesId });
    const contextBook = pickDefaultContextBook(seriesBooks);
    if (contextBook === null) {
      continue;
    }
    for (const bookId of resolveAllowedBookIds({
      contextBook,
      includeFuture: false,
      seriesBooks,
    })) {
      allowed.add(bookId);
    }
  }
  return allowed;
}

export function pickDefaultContextBook<Book extends SeriesReadingContextMember>(
  seriesBooks: Book[],
): Nullable<Book> {
  const defaultContext = resolveDefaultReadingContext({
    books: seriesBooks.map((book) => ({
      createdAt: book.createdAt,
      finishedAt: book.readingProgress?.finishedAt ?? null,
      id: book.id,
      partNumber: book.partNumber,
    })),
  });
  return seriesBooks.find((book) => book.id === defaultContext.contextBookId) ?? null;
}
