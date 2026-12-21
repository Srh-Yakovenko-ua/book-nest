import type {
  Nullable,
  ReadingStatus,
  TimelineEventPositionStatus,
  TimelineReadingPosition,
} from "@app/shared";

import { resolveTimelineReadingPosition, timelineEventPositionStatus } from "@app/shared";
import { describe, expect, it } from "vitest";

type TimelineReader = Pick<TimelineReadingPosition, "currentPage" | "state">;

const BOOK_PAGES = 100;

const READING_POSITION_ROWS = [
  {
    currentPage: 50,
    expected: { currentPage: 50, isDnf: false, positionKnown: true, state: "comparable" },
    name: "compares a reader at a valid page",
    readingStatus: "reading",
  },
  {
    currentPage: null,
    expected: { currentPage: null, isDnf: false, positionKnown: false, state: "unknown" },
    name: "treats a reader without a page as unknown",
    readingStatus: "reading",
  },
  {
    currentPage: 120,
    expected: { currentPage: null, isDnf: false, positionKnown: false, state: "unknown" },
    name: "treats a page past the page count as unknown",
    readingStatus: "reading",
  },
  {
    currentPage: -5,
    expected: { currentPage: null, isDnf: false, positionKnown: false, state: "unknown" },
    name: "treats a negative page as unknown",
    readingStatus: "paused",
  },
  {
    currentPage: 30,
    expected: { currentPage: 30, isDnf: true, positionKnown: true, state: "comparable" },
    name: "compares an abandoned reader at a valid page and flags it as dnf",
    readingStatus: "dnf",
  },
  {
    currentPage: null,
    expected: { currentPage: null, isDnf: true, positionKnown: false, state: "unknown" },
    name: "treats an abandoned reader without a page as unknown and flags it as dnf",
    readingStatus: "dnf",
  },
  {
    currentPage: 80,
    expected: { currentPage: null, isDnf: false, positionKnown: false, state: "finished" },
    name: "marks a finished reader as finished without a comparable page",
    readingStatus: "finished",
  },
  {
    currentPage: 10,
    expected: { currentPage: null, isDnf: false, positionKnown: false, state: "not_started" },
    name: "treats a want to read book with a stale page as not started",
    readingStatus: "want_to_read",
  },
] satisfies {
  currentPage: Nullable<number>;
  expected: Omit<TimelineReadingPosition, "guardDefault">;
  name: string;
  readingStatus: ReadingStatus;
}[];

const READER = {
  comparableAtPage50: { currentPage: 50, state: "comparable" },
  finished: { currentPage: null, state: "finished" },
  notStarted: { currentPage: null, state: "not_started" },
  unknown: { currentPage: null, state: "unknown" },
} satisfies Record<string, TimelineReader>;

const EVENT_STATUS_ROWS = [
  {
    expected: "reached",
    name: "reaches an event on the reader page",
    pageNumber: 50,
    reader: READER.comparableAtPage50,
  },
  {
    expected: "future",
    name: "puts an event one page past the reader in the future",
    pageNumber: 51,
    reader: READER.comparableAtPage50,
  },
  {
    expected: "unknown",
    name: "leaves a page-less event unknown for a reader at a comparable page",
    pageNumber: null,
    reader: READER.comparableAtPage50,
  },
  {
    expected: "reached",
    name: "reaches a late event for a finished reader",
    pageNumber: 400,
    reader: READER.finished,
  },
  {
    expected: "reached",
    name: "reaches a page-less event for a finished reader",
    pageNumber: null,
    reader: READER.finished,
  },
  {
    expected: "future",
    name: "puts an early event in the future for a reader who has not started",
    pageNumber: 1,
    reader: READER.notStarted,
  },
  {
    expected: "future",
    name: "puts a page-less event in the future for a reader who has not started",
    pageNumber: null,
    reader: READER.notStarted,
  },
  {
    expected: "unknown",
    name: "leaves an early event unknown while the reader position is unknown",
    pageNumber: 1,
    reader: READER.unknown,
  },
  {
    expected: "unknown",
    name: "leaves a page-less event unknown while the reader position is unknown",
    pageNumber: null,
    reader: READER.unknown,
  },
] satisfies {
  expected: TimelineEventPositionStatus;
  name: string;
  pageNumber: Nullable<number>;
  reader: TimelineReader;
}[];

describe("resolveTimelineReadingPosition", () => {
  it.each(READING_POSITION_ROWS)("$name", ({ currentPage, expected, readingStatus }) => {
    const position = resolveTimelineReadingPosition({
      currentPage,
      pagesCount: BOOK_PAGES,
      readingStatus,
    });

    expect(position).toEqual({ ...expected, guardDefault: true });
  });
});

describe("timelineEventPositionStatus", () => {
  it.each(EVENT_STATUS_ROWS)("$name", ({ expected, pageNumber, reader }) => {
    expect(timelineEventPositionStatus({ pageNumber, reader })).toBe(expected);
  });
});
