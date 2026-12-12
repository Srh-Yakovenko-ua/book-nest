import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { SeriesWindowMember } from "./default-reader-window.js";
import type { ReaderSafeBook, ReaderSafeBookRule } from "./reader-safe-books.js";

import { resolveReaderSafeBookRules } from "./reader-safe-books.js";

type ReadingProgress = ReaderSafeBook["readingProgress"];

type SeriesCase = {
  books: ReaderSafeBook[];
  expected: Record<string, ReaderSafeBookRule>;
  label: string;
  seriesMembers: SeriesWindowMember[];
};

type StatusCase = {
  expected: Nullable<ReaderSafeBookRule>;
  progress: ReadingProgress;
  progressLabel: string;
  readingStatus: string;
};

const FIXTURE = {
  createdAt: new Date("2026-01-01T09:00:00.000Z"),
  finishedAt: new Date("2026-02-05T00:00:00.000Z"),
  ids: {
    firstPart: "11111111-1111-4111-8111-111111111111",
    secondPart: "22222222-2222-4222-8222-222222222222",
    series: "55555555-5555-4555-8555-555555555555",
    standalone: "99999999-9999-4999-8999-999999999999",
    thirdPart: "33333333-3333-4333-8333-333333333333",
  },
} as const;

const RULE: { all: ReaderSafeBookRule; throughPage: (page: number) => ReaderSafeBookRule } = {
  all: { kind: "all" },
  throughPage: (page) => ({ kind: "through_page", page }),
};

function seriesBook({
  currentPage,
  id,
  readingStatus,
}: {
  currentPage: Nullable<number>;
  id: string;
  readingStatus: string;
}): ReaderSafeBook {
  return {
    id,
    readingProgress: { currentPage },
    readingStatus,
    seriesId: FIXTURE.ids.series,
  };
}

function seriesMember({
  finished,
  id,
  partNumber,
}: {
  finished: boolean;
  id: string;
  partNumber: number;
}): SeriesWindowMember {
  return {
    createdAt: FIXTURE.createdAt,
    id,
    partNumber,
    readingProgress: { finishedAt: finished ? FIXTURE.finishedAt : null },
    seriesId: FIXTURE.ids.series,
  };
}

function standaloneRule({
  progress,
  readingStatus,
}: {
  progress: ReadingProgress;
  readingStatus: string;
}): Nullable<ReaderSafeBookRule> {
  const rules = resolveReaderSafeBookRules({
    books: [
      { id: FIXTURE.ids.standalone, readingProgress: progress, readingStatus, seriesId: null },
    ],
    seriesMembers: [],
  });
  return rules.get(FIXTURE.ids.standalone) ?? null;
}

describe("resolveReaderSafeBookRules reading status matrix", () => {
  const STATUS_MATRIX: StatusCase[] = [
    {
      expected: RULE.all,
      progress: { currentPage: 120 },
      progressLabel: "page 120",
      readingStatus: "finished",
    },
    { expected: RULE.all, progress: null, progressLabel: "no progress", readingStatus: "finished" },
    {
      expected: RULE.all,
      progress: { currentPage: null },
      progressLabel: "no current page",
      readingStatus: "rereading",
    },
    {
      expected: RULE.throughPage(120),
      progress: { currentPage: 120 },
      progressLabel: "page 120",
      readingStatus: "reading",
    },
    {
      expected: RULE.throughPage(120),
      progress: { currentPage: 120 },
      progressLabel: "page 120",
      readingStatus: "paused",
    },
    {
      expected: RULE.throughPage(120),
      progress: { currentPage: 120 },
      progressLabel: "page 120",
      readingStatus: "dnf",
    },
    {
      expected: RULE.throughPage(1),
      progress: { currentPage: 1 },
      progressLabel: "page 1",
      readingStatus: "reading",
    },
    { expected: null, progress: null, progressLabel: "no progress", readingStatus: "reading" },
    {
      expected: null,
      progress: { currentPage: null },
      progressLabel: "no current page",
      readingStatus: "paused",
    },
    { expected: null, progress: { currentPage: 0 }, progressLabel: "page 0", readingStatus: "dnf" },
    {
      expected: null,
      progress: { currentPage: -5 },
      progressLabel: "a negative page",
      readingStatus: "reading",
    },
    {
      expected: null,
      progress: { currentPage: 12.5 },
      progressLabel: "a fractional page",
      readingStatus: "reading",
    },
    {
      expected: null,
      progress: { currentPage: 120 },
      progressLabel: "a stored page 120",
      readingStatus: "not_started",
    },
    {
      expected: null,
      progress: { currentPage: 120 },
      progressLabel: "a stored page 120",
      readingStatus: "want_to_read",
    },
    {
      expected: null,
      progress: { currentPage: 120 },
      progressLabel: "page 120",
      readingStatus: "abandoned",
    },
    {
      expected: null,
      progress: { currentPage: 120 },
      progressLabel: "page 120",
      readingStatus: "Finished",
    },
  ];

  it.each(STATUS_MATRIX)(
    "resolves a standalone $readingStatus book with $progressLabel",
    ({ expected, progress, readingStatus }) => {
      expect(standaloneRule({ progress, readingStatus })).toEqual(expected);
    },
  );
});

describe("resolveReaderSafeBookRules default series window", () => {
  const SERIES_CASES: SeriesCase[] = [
    {
      books: [
        seriesBook({ currentPage: null, id: FIXTURE.ids.firstPart, readingStatus: "finished" }),
        seriesBook({ currentPage: 120, id: FIXTURE.ids.secondPart, readingStatus: "reading" }),
      ],
      expected: { [FIXTURE.ids.firstPart]: RULE.all },
      label: "hides a reading second part while the first part is the last finished one",
      seriesMembers: [
        seriesMember({ finished: true, id: FIXTURE.ids.firstPart, partNumber: 1 }),
        seriesMember({ finished: false, id: FIXTURE.ids.secondPart, partNumber: 2 }),
      ],
    },
    {
      books: [
        seriesBook({ currentPage: 80, id: FIXTURE.ids.firstPart, readingStatus: "reading" }),
        seriesBook({ currentPage: 120, id: FIXTURE.ids.secondPart, readingStatus: "reading" }),
      ],
      expected: { [FIXTURE.ids.firstPart]: RULE.throughPage(80) },
      label: "keeps only the first part while nothing in the series is finished",
      seriesMembers: [
        seriesMember({ finished: false, id: FIXTURE.ids.firstPart, partNumber: 1 }),
        seriesMember({ finished: false, id: FIXTURE.ids.secondPart, partNumber: 2 }),
      ],
    },
    {
      books: [
        seriesBook({ currentPage: 80, id: FIXTURE.ids.firstPart, readingStatus: "reading" }),
        seriesBook({ currentPage: null, id: FIXTURE.ids.secondPart, readingStatus: "finished" }),
      ],
      expected: {
        [FIXTURE.ids.firstPart]: RULE.throughPage(80),
        [FIXTURE.ids.secondPart]: RULE.all,
      },
      label: "opens the earlier part when a later part is the last finished one",
      seriesMembers: [
        seriesMember({ finished: false, id: FIXTURE.ids.firstPart, partNumber: 1 }),
        seriesMember({ finished: true, id: FIXTURE.ids.secondPart, partNumber: 2 }),
      ],
    },
    {
      books: [
        seriesBook({ currentPage: 120, id: FIXTURE.ids.secondPart, readingStatus: "reading" }),
      ],
      expected: { [FIXTURE.ids.secondPart]: RULE.throughPage(120) },
      label: "lets a finished part the character never appears in widen the window",
      seriesMembers: [
        seriesMember({ finished: false, id: FIXTURE.ids.firstPart, partNumber: 1 }),
        seriesMember({ finished: false, id: FIXTURE.ids.secondPart, partNumber: 2 }),
        seriesMember({ finished: true, id: FIXTURE.ids.thirdPart, partNumber: 3 }),
      ],
    },
    {
      books: [
        seriesBook({ currentPage: null, id: FIXTURE.ids.firstPart, readingStatus: "finished" }),
      ],
      expected: {},
      label: "fails closed for a series book whose series members are missing",
      seriesMembers: [],
    },
    {
      books: [
        {
          id: FIXTURE.ids.standalone,
          readingProgress: null,
          readingStatus: "finished",
          seriesId: null,
        },
        seriesBook({ currentPage: 120, id: FIXTURE.ids.secondPart, readingStatus: "reading" }),
      ],
      expected: { [FIXTURE.ids.standalone]: RULE.all },
      label: "keeps a standalone book eligible next to a hidden series part",
      seriesMembers: [
        seriesMember({ finished: true, id: FIXTURE.ids.firstPart, partNumber: 1 }),
        seriesMember({ finished: false, id: FIXTURE.ids.secondPart, partNumber: 2 }),
      ],
    },
  ];

  it.each(SERIES_CASES)("$label", ({ books, expected, seriesMembers }) => {
    const rules = resolveReaderSafeBookRules({ books, seriesMembers });

    expect(Object.fromEntries(rules)).toEqual(expected);
  });
});
