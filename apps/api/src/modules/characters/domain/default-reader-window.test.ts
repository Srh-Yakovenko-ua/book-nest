import type { Nullable, ReadingStatus, SeriesReadingContextSource } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { ReaderSourceBook } from "./default-reader-window.js";

import { READER_AGGREGATE_SOURCE_BOOK_WHERE } from "../../../core/database/reader-source-book.js";
import {
  collectAggregateSourceBookIds,
  isAggregateSourceBook,
  resolveAsOfSourceBookIds,
  resolveSeriesSourceAnchor,
} from "./default-reader-window.js";

type AggregateSourceRow = {
  name: string;
  readingProgress: ReaderSourceBook["readingProgress"];
  readingStatus: string;
};

type SourceAnchorSummary = {
  anchorId: Nullable<string>;
  source: SeriesReadingContextSource;
};

const BOOK = {
  first: "book-1",
  second: "book-2",
  third: "book-3",
};

const ELIGIBLE_SOURCE_ROWS = [
  { name: "a finished book without progress", readingProgress: null, readingStatus: "finished" },
  {
    name: "a book being read at a known page",
    readingProgress: { currentPage: 70 },
    readingStatus: "reading",
  },
  {
    name: "a paused book at a known page",
    readingProgress: { currentPage: 12 },
    readingStatus: "paused",
  },
  {
    name: "a reread book at a known page",
    readingProgress: { currentPage: 5 },
    readingStatus: "rereading",
  },
  {
    name: "an abandoned book at a known page",
    readingProgress: { currentPage: 40 },
    readingStatus: "dnf",
  },
] satisfies AggregateSourceRow[];

const INELIGIBLE_SOURCE_ROWS = [
  {
    name: "a book being read without a progress row",
    readingProgress: null,
    readingStatus: "reading",
  },
  {
    name: "a book being read without a current page",
    readingProgress: { currentPage: null },
    readingStatus: "reading",
  },
  {
    name: "a paused book at page zero",
    readingProgress: { currentPage: 0 },
    readingStatus: "paused",
  },
  { name: "an abandoned book without a page", readingProgress: null, readingStatus: "dnf" },
  {
    name: "a not started book with a stale page",
    readingProgress: { currentPage: 40 },
    readingStatus: "not_started",
  },
  {
    name: "a want to read book with a stale page",
    readingProgress: { currentPage: 40 },
    readingStatus: "want_to_read",
  },
  {
    name: "a book with an unrecognised status and a page",
    readingProgress: { currentPage: 40 },
    readingStatus: "lost",
  },
] satisfies AggregateSourceRow[];

const SERIES = {
  allEarlierPartsFinished: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "finished" }),
    sourceBook({ id: BOOK.second, partNumber: 2, readingStatus: "finished" }),
    sourceBook({ currentPage: 30, id: BOOK.third, partNumber: 3, readingStatus: "reading" }),
  ],
  duplicateParts: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "finished" }),
    sourceBook({ id: BOOK.second, partNumber: 1, readingStatus: "finished" }),
  ],
  finishedThenReading: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "finished" }),
    sourceBook({ currentPage: 70, id: BOOK.second, partNumber: 2, readingStatus: "reading" }),
    sourceBook({ id: BOOK.third, partNumber: 3, readingStatus: "not_started" }),
  ],
  laterPartFinished: [
    sourceBook({ currentPage: 40, id: BOOK.first, partNumber: 1, readingStatus: "reading" }),
    sourceBook({ id: BOOK.second, partNumber: 2, readingStatus: "not_started" }),
    sourceBook({ id: BOOK.third, partNumber: 3, readingStatus: "finished" }),
  ],
  nothingStarted: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "not_started" }),
    sourceBook({ id: BOOK.second, partNumber: 2, readingStatus: "want_to_read" }),
  ],
  onlyLastFinished: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "not_started" }),
    sourceBook({ id: BOOK.second, partNumber: 2, readingStatus: "want_to_read" }),
    sourceBook({ id: BOOK.third, partNumber: 3, readingStatus: "finished" }),
  ],
  readingWithoutPage: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "finished" }),
    sourceBook({ currentPage: null, id: BOOK.second, partNumber: 2, readingStatus: "reading" }),
  ],
  sharedEarlierPart: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "finished" }),
    sourceBook({ id: BOOK.second, partNumber: 1, readingStatus: "finished" }),
    sourceBook({ currentPage: 30, id: BOOK.third, partNumber: 3, readingStatus: "reading" }),
  ],
  twoActive: [
    sourceBook({ currentPage: 10, id: BOOK.first, partNumber: 1, readingStatus: "reading" }),
    sourceBook({ currentPage: 20, id: BOOK.second, partNumber: 2, readingStatus: "paused" }),
  ],
  unnumberedParts: [
    sourceBook({ id: BOOK.first, partNumber: null, readingStatus: "finished" }),
    sourceBook({ id: BOOK.second, partNumber: null, readingStatus: "finished" }),
  ],
  unnumberedSibling: [
    sourceBook({ id: BOOK.first, partNumber: 1, readingStatus: "finished" }),
    sourceBook({ id: BOOK.second, partNumber: null, readingStatus: "not_started" }),
    sourceBook({ currentPage: 30, id: BOOK.third, partNumber: 3, readingStatus: "reading" }),
  ],
};

const AMBIGUOUS_FINISHED_SERIES = [
  { books: SERIES.unnumberedParts, name: "no part numbers" },
  { books: SERIES.duplicateParts, name: "a duplicate part number" },
];

function anchorOf(seriesBooks: readonly ReaderSourceBook[]): SourceAnchorSummary {
  const { anchor, source } = resolveSeriesSourceAnchor(seriesBooks);
  return { anchorId: anchor?.id ?? null, source };
}

function asOfWindow({
  anchorId,
  seriesBooks,
}: {
  anchorId: string;
  seriesBooks: readonly ReaderSourceBook[];
}): string[] {
  const anchor = seriesBooks.find((book) => book.id === anchorId);
  if (anchor === undefined) {
    throw new Error(`Anchor ${anchorId} is not part of the series fixture`);
  }
  return sorted(resolveAsOfSourceBookIds({ anchor, seriesBooks }));
}

function sorted(ids: readonly string[]): string[] {
  return [...ids].sort();
}

function sourceBook({
  currentPage,
  id,
  partNumber,
  readingStatus,
}: {
  currentPage?: Nullable<number>;
  id: string;
  partNumber: Nullable<number>;
  readingStatus: ReadingStatus;
}): ReaderSourceBook {
  return {
    id,
    partNumber,
    readingProgress: currentPage === undefined ? null : { currentPage },
    readingStatus,
  };
}

describe("isAggregateSourceBook", () => {
  it.each(ELIGIBLE_SOURCE_ROWS)(
    "counts $name as an aggregate source",
    ({ readingProgress, readingStatus }) => {
      const book = { id: "book", partNumber: null, readingProgress, readingStatus };

      expect(isAggregateSourceBook(book)).toBe(true);
    },
  );

  it.each(INELIGIBLE_SOURCE_ROWS)(
    "leaves $name out of the aggregate sources",
    ({ readingProgress, readingStatus }) => {
      const book = { id: "book", partNumber: null, readingProgress, readingStatus };

      expect(isAggregateSourceBook(book)).toBe(false);
    },
  );
});

describe("READER_AGGREGATE_SOURCE_BOOK_WHERE", () => {
  it("admits finished books and dnf, paused, reading or rereading books only past page zero", () => {
    expect(READER_AGGREGATE_SOURCE_BOOK_WHERE).toEqual({
      OR: [
        { readingStatus: "finished" },
        {
          readingProgress: { is: { currentPage: { gt: 0 } } },
          readingStatus: { in: ["dnf", "paused", "reading", "rereading"] },
        },
      ],
    });
  });
});

describe("collectAggregateSourceBookIds", () => {
  it("collects a finished book and a book being read at a known page but not an unread one", () => {
    const ids = collectAggregateSourceBookIds(SERIES.finishedThenReading);

    expect(sorted(ids)).toEqual([BOOK.first, BOOK.second]);
  });

  it("collects a finished later part while the earlier parts are unread", () => {
    expect(collectAggregateSourceBookIds(SERIES.onlyLastFinished)).toEqual([BOOK.third]);
  });

  it("collects each started book on its own without assuming series order", () => {
    const ids = collectAggregateSourceBookIds(SERIES.laterPartFinished);

    expect(sorted(ids)).toEqual([BOOK.first, BOOK.third]);
  });

  it("leaves out a book being read without a known page", () => {
    expect(collectAggregateSourceBookIds(SERIES.readingWithoutPage)).toEqual([BOOK.first]);
  });

  it.each(AMBIGUOUS_FINISHED_SERIES)(
    "collects both finished books of a series with $name",
    ({ books }) => {
      expect(sorted(collectAggregateSourceBookIds(books))).toEqual([BOOK.first, BOOK.second]);
    },
  );
});

describe("resolveAsOfSourceBookIds", () => {
  it("keeps the first part alone while the later parts are not finished", () => {
    const ids = asOfWindow({ anchorId: BOOK.first, seriesBooks: SERIES.finishedThenReading });

    expect(ids).toEqual([BOOK.first]);
  });

  it("adds the finished earlier part to the window of the book being read", () => {
    const ids = asOfWindow({ anchorId: BOOK.second, seriesBooks: SERIES.finishedThenReading });

    expect(ids).toEqual([BOOK.first, BOOK.second]);
  });

  it("keeps a finished anchor alone when the earlier parts are unread", () => {
    const ids = asOfWindow({ anchorId: BOOK.third, seriesBooks: SERIES.onlyLastFinished });

    expect(ids).toEqual([BOOK.third]);
  });

  it("never adds a later part even when it is finished", () => {
    const ids = asOfWindow({ anchorId: BOOK.first, seriesBooks: SERIES.laterPartFinished });

    expect(ids).toEqual([BOOK.first]);
  });

  it.each(AMBIGUOUS_FINISHED_SERIES)(
    "narrows the window to the chosen book in a series with $name",
    ({ books }) => {
      expect(asOfWindow({ anchorId: BOOK.first, seriesBooks: books })).toEqual([BOOK.first]);
      expect(asOfWindow({ anchorId: BOOK.second, seriesBooks: books })).toEqual([BOOK.second]);
    },
  );

  it("keeps an unread anchor in its own window and skips the earlier part still being read", () => {
    const ids = asOfWindow({ anchorId: BOOK.third, seriesBooks: SERIES.finishedThenReading });

    expect(ids).toEqual([BOOK.first, BOOK.third]);
  });

  it("adds every finished earlier part when the part numbers up to the anchor are unique", () => {
    const ids = asOfWindow({ anchorId: BOOK.third, seriesBooks: SERIES.allEarlierPartsFinished });

    expect(ids).toEqual([BOOK.first, BOOK.second, BOOK.third]);
  });

  it("narrows the window to the anchor when two earlier parts share a part number", () => {
    const ids = asOfWindow({ anchorId: BOOK.third, seriesBooks: SERIES.sharedEarlierPart });

    expect(ids).toEqual([BOOK.third]);
  });

  it("narrows the window to the anchor when another series book has no part number", () => {
    const ids = asOfWindow({ anchorId: BOOK.third, seriesBooks: SERIES.unnumberedSibling });

    expect(ids).toEqual([BOOK.third]);
  });
});

describe("resolveSeriesSourceAnchor", () => {
  it("anchors on the one book being read", () => {
    expect(anchorOf(SERIES.finishedThenReading)).toEqual({
      anchorId: BOOK.second,
      source: "current_book",
    });
  });

  it("anchors on the finished last part when nothing is being read", () => {
    expect(anchorOf(SERIES.onlyLastFinished)).toEqual({
      anchorId: BOOK.third,
      source: "last_finished_book",
    });
  });

  it.each(AMBIGUOUS_FINISHED_SERIES)(
    "reports an ambiguous anchor for finished books with $name",
    ({ books }) => {
      expect(anchorOf(books)).toEqual({ anchorId: null, source: "ambiguous" });
    },
  );

  it("reports an ambiguous anchor when more than one book is in progress", () => {
    expect(anchorOf(SERIES.twoActive)).toEqual({ anchorId: null, source: "ambiguous" });
  });

  it("reports no anchor when nothing in the series is started", () => {
    expect(anchorOf(SERIES.nothingStarted)).toEqual({ anchorId: null, source: "none" });
  });
});
