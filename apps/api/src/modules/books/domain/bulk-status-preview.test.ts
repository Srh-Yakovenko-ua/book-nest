import type { BulkStatusImpact, ReadingStatus } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CreateReadingProgressData } from "../infrastructure/books.repository.js";
import type { BulkOwnershipSnapshot } from "./bulk-ownership-decision.js";
import type { ReadingPreviewSnapshot } from "./bulk-status-preview.js";

import { previewOwnershipChange, previewReadingChange } from "./bulk-status-preview.js";

const BOOK_ID = "22222222-2222-4222-8222-222222222201";
const DATE = "2026-07-07";
const NOW = new Date("2026-07-07T09:00:00.000Z");
const STARTED_AT = new Date("2026-03-01T00:00:00.000Z");

const ACTIVE_CYCLE: NonNullable<ReadingPreviewSnapshot["activeCycle"]> = {
  endedAt: null,
  finishedAt: null,
  id: "33333333-3333-4333-8333-333333333301",
  startedAt: STARTED_AT,
  state: "active",
};

function ownership(overrides: Partial<BulkOwnershipSnapshot> = {}): BulkOwnershipSnapshot {
  return {
    hasActiveLoan: false,
    hasActiveOrderItem: false,
    hasPurchaseInfo: false,
    ownershipStatus: "none",
    ...overrides,
  };
}

function progress(overrides: Partial<CreateReadingProgressData> = {}): CreateReadingProgressData {
  return {
    abandonedAt: null,
    currentPage: null,
    finishedAt: null,
    impression: null,
    lastProgressUpdateAt: null,
    note: null,
    pausedAt: null,
    rating: null,
    startedAt: null,
    ...overrides,
  };
}

function reading(overrides: Partial<ReadingPreviewSnapshot> = {}): ReadingPreviewSnapshot {
  return {
    activeCycle: null,
    id: BOOK_ID,
    pagesCount: 320,
    progress: null,
    queuePosition: null,
    readingStatus: "not_started",
    ...overrides,
  };
}

describe("previewReadingChange", () => {
  it.each([
    {
      impacts: [],
      name: "an untouched book that is only marked as wanted",
      snapshot: reading(),
      target: "want_to_read",
    },
    {
      impacts: ["cycle", "progress"],
      name: "a first start",
      snapshot: reading(),
      target: "reading",
    },
    {
      impacts: ["cycle", "progress"],
      name: "a first start of a queued book, which keeps its place",
      snapshot: reading({ queuePosition: 2 }),
      target: "reading",
    },
    {
      impacts: ["cycle", "goals", "progress", "queue"],
      name: "a queued book that gets finished",
      snapshot: reading({ queuePosition: 2 }),
      target: "finished",
    },
    {
      impacts: ["cycle", "progress", "queue"],
      name: "a queued book that gets abandoned",
      snapshot: reading({ queuePosition: 2 }),
      target: "dnf",
    },
    {
      impacts: ["progress"],
      name: "a pause inside an open cycle",
      snapshot: reading({
        activeCycle: ACTIVE_CYCLE,
        progress: progress({ startedAt: STARTED_AT }),
        readingStatus: "reading",
      }),
      target: "paused",
    },
    {
      impacts: [],
      name: "a reread that keeps the open cycle and its saved values",
      snapshot: reading({
        activeCycle: ACTIVE_CYCLE,
        progress: progress({ currentPage: 10, startedAt: new Date(STARTED_AT) }),
        readingStatus: "reading",
      }),
      target: "rereading",
    },
    {
      impacts: ["cycle", "progress"],
      name: "a reset that closes the open cycle",
      snapshot: reading({
        activeCycle: ACTIVE_CYCLE,
        progress: progress({ startedAt: STARTED_AT }),
        readingStatus: "reading",
      }),
      target: "want_to_read",
    },
    {
      impacts: ["progress"],
      name: "a finished book that goes back to wanted, whose finished cycle stays",
      snapshot: reading({
        progress: progress({ finishedAt: STARTED_AT }),
        readingStatus: "finished",
      }),
      target: "want_to_read",
    },
  ] satisfies {
    impacts: BulkStatusImpact[];
    name: string;
    snapshot: ReadingPreviewSnapshot;
    target: ReadingStatus;
  }[])("lists the impacts of $name", ({ impacts, snapshot, target }) => {
    expect(previewReadingChange({ bookId: BOOK_ID, date: DATE, snapshot, target })).toEqual({
      bookId: BOOK_ID,
      impacts,
      status: "ready",
    });
  });

  it.each([
    {
      detailCode: "ambiguous_cycle",
      snapshot: reading({ readingStatus: "paused" }),
      target: "reading",
    },
    {
      detailCode: "protected_loss",
      snapshot: reading({ progress: progress({ rating: 8 }), readingStatus: "finished" }),
      target: "want_to_read",
    },
  ] satisfies { detailCode: string; snapshot: ReadingPreviewSnapshot; target: ReadingStatus }[])(
    "blocks a change with $detailCode",
    ({ detailCode, snapshot, target }) => {
      expect(previewReadingChange({ bookId: BOOK_ID, date: DATE, snapshot, target })).toEqual({
        bookId: BOOK_ID,
        detailCode,
        status: "blocked",
      });
    },
  );

  it("reports a book at the target as already and a missing one as unavailable", () => {
    const change = { bookId: BOOK_ID, date: DATE, target: "not_started" } as const;

    expect(previewReadingChange({ ...change, snapshot: reading() })).toEqual({
      bookId: BOOK_ID,
      status: "already",
    });
    expect(previewReadingChange({ ...change, snapshot: undefined })).toEqual({
      bookId: BOOK_ID,
      status: "unavailable",
    });
  });
});

describe("previewOwnershipChange", () => {
  it("reports an allowed change as ready without impacts", () => {
    expect(
      previewOwnershipChange({
        bookId: BOOK_ID,
        expectedSource: "none",
        now: NOW,
        snapshot: ownership(),
        target: "owned",
      }),
    ).toEqual({ bookId: BOOK_ID, impacts: [], status: "ready" });
  });

  it("treats a book already at the target as changed when a none source was expected", () => {
    const change = {
      bookId: BOOK_ID,
      now: NOW,
      snapshot: ownership({ ownershipStatus: "owned" }),
      target: "owned",
    } as const;

    expect(previewOwnershipChange({ ...change, expectedSource: undefined })).toEqual({
      bookId: BOOK_ID,
      status: "already",
    });
    expect(previewOwnershipChange({ ...change, expectedSource: "none" })).toEqual({
      bookId: BOOK_ID,
      detailCode: "source_changed",
      status: "blocked",
    });
  });

  it("reports a missing book as unavailable", () => {
    expect(
      previewOwnershipChange({
        bookId: BOOK_ID,
        expectedSource: undefined,
        now: NOW,
        snapshot: undefined,
        target: "owned",
      }),
    ).toEqual({ bookId: BOOK_ID, status: "unavailable" });
  });
});
