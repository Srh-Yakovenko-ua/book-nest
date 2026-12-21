import type { Nullable, ReadingStatus, SeriesReadingContextSource } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";

import { assertNever } from "../../../core/assert-never.js";

export type ReaderSourceBook = {
  id: string;
  partNumber: Nullable<number>;
  readingProgress: Nullable<{ currentPage: Nullable<number> }>;
  readingStatus: string;
};

type OrderedBook = {
  id: string;
  partNumber: Nullable<number>;
};

type ReaderSourceStage = "abandoned" | "finished" | "in_progress" | "unread";

type SeriesSourceAnchor<Book extends ReaderSourceBook> = {
  anchor: Nullable<Book>;
  source: SeriesReadingContextSource;
};

const READER_SOURCE_STAGE_BY_STATUS: Record<ReadingStatus, ReaderSourceStage> = {
  dnf: "abandoned",
  finished: "finished",
  not_started: "unread",
  paused: "in_progress",
  reading: "in_progress",
  rereading: "in_progress",
  want_to_read: "unread",
};

export function collectAggregateSourceBookIds(books: readonly ReaderSourceBook[]): string[] {
  return books.filter((book) => isAggregateSourceBook(book)).map((book) => book.id);
}

export function isAggregateSourceBook(book: ReaderSourceBook): boolean {
  const stage = readerSourceStageOf(book);
  switch (stage) {
    case "abandoned":
    case "in_progress":
      return hasKnownReadingProgress(book);
    case "finished":
      return true;
    case "unread":
      return false;
    default:
      return assertNever(stage);
  }
}

export function readerSourceStageOf(
  book: Pick<ReaderSourceBook, "readingStatus">,
): ReaderSourceStage {
  const status = ReadingStatusSchema.safeParse(book.readingStatus);
  return status.success ? READER_SOURCE_STAGE_BY_STATUS[status.data] : "unread";
}

export function resolveAsOfSourceBookIds({
  anchor,
  seriesBooks,
}: {
  anchor: OrderedBook;
  seriesBooks: readonly ReaderSourceBook[];
}): string[] {
  const anchorPart = anchor.partNumber;
  const otherBooks = seriesBooks.filter((book) => book.id !== anchor.id);
  if (anchorPart === null || hasAmbiguousOrderUpTo({ anchorPart, otherBooks })) {
    return [anchor.id];
  }
  const earlierCompletedIds = otherBooks
    .filter(
      (book) =>
        book.partNumber !== null &&
        book.partNumber < anchorPart &&
        readerSourceStageOf(book) === "finished",
    )
    .map((book) => book.id);
  return [anchor.id, ...earlierCompletedIds];
}

export function resolveSeriesSourceAnchor<Book extends ReaderSourceBook>(
  seriesBooks: readonly Book[],
): SeriesSourceAnchor<Book> {
  const inProgress = seriesBooks.filter((book) => readerSourceStageOf(book) === "in_progress");
  const [onlyInProgress, ...otherInProgress] = inProgress;
  if (onlyInProgress !== undefined) {
    return otherInProgress.length === 0
      ? { anchor: onlyInProgress, source: "current_book" }
      : { anchor: null, source: "ambiguous" };
  }
  const finished = seriesBooks.filter((book) => readerSourceStageOf(book) === "finished");
  if (finished.length === 0) {
    return { anchor: null, source: "none" };
  }
  const latestFinished = pickUnambiguousLatest(finished);
  return latestFinished === null
    ? { anchor: null, source: "ambiguous" }
    : { anchor: latestFinished, source: "last_finished_book" };
}

function hasAmbiguousOrderUpTo({
  anchorPart,
  otherBooks,
}: {
  anchorPart: number;
  otherBooks: readonly OrderedBook[];
}): boolean {
  if (otherBooks.some((book) => book.partNumber === null)) {
    return true;
  }
  const partsUpToAnchor = [
    anchorPart,
    ...otherBooks.flatMap((book) =>
      book.partNumber !== null && book.partNumber <= anchorPart ? [book.partNumber] : [],
    ),
  ];
  return new Set(partsUpToAnchor).size !== partsUpToAnchor.length;
}

function hasKnownReadingProgress(book: Pick<ReaderSourceBook, "readingProgress">): boolean {
  const currentPage = book.readingProgress?.currentPage ?? null;
  return currentPage !== null && Number.isSafeInteger(currentPage) && currentPage > 0;
}

function pickUnambiguousLatest<Book extends OrderedBook>(books: readonly Book[]): Nullable<Book> {
  const [first, ...rest] = books;
  if (first === undefined) {
    return null;
  }
  if (rest.length === 0) {
    return first;
  }
  const partNumbers = books.map((book) => book.partNumber);
  const knownPartNumbers = partNumbers.filter(
    (partNumber): partNumber is number => partNumber !== null,
  );
  if (knownPartNumbers.length !== partNumbers.length) {
    return null;
  }
  const latestPart = Math.max(...knownPartNumbers);
  const [latest, ...tiedWithLatest] = books.filter((book) => book.partNumber === latestPart);
  return tiedWithLatest.length === 0 && latest !== undefined ? latest : null;
}
