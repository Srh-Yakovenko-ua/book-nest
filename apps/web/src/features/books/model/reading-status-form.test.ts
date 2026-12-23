import type { BookView, Nullable, ReadingProgressView, ReadingStatus } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { ReadingStatusFormValues } from "./reading-status-form";

import {
  buildReadingStatusPayload,
  defaultReadingPage,
  hasReadingStatusChanges,
  initialReadingStatusValues,
  isReadingStatusDraftDirty,
  readingFieldsFor,
  readingResetPlan,
  readingStatusChoice,
} from "./reading-status-form";

type FormBook = Pick<BookView, "readingProgress" | "readingStatus">;

const TODAY = "2026-12-18";

const NO_PROGRESS: ReadingProgressView = {
  abandonedAt: null,
  currentPage: null,
  finishedAt: null,
  impression: null,
  lastProgressUpdateAt: null,
  note: null,
  pausedAt: null,
  rating: null,
  startedAt: null,
};

function bookIn(readingStatus: ReadingStatus, progress: Partial<ReadingProgressView>): FormBook {
  return { readingProgress: { ...NO_PROGRESS, ...progress }, readingStatus };
}

const FINISHED = bookIn("finished", {
  currentPage: 336,
  finishedAt: "2026-11-20",
  impression: "Чудова збірка",
  rating: 8,
  startedAt: "2026-10-01",
});
const ABANDONED = bookIn("dnf", {
  abandonedAt: "2026-10-05",
  currentPage: 120,
  note: "Не моє",
  startedAt: "2026-09-01",
});
const PAUSED = bookIn("paused", {
  currentPage: 200,
  note: "Відпустка",
  pausedAt: "2026-11-01",
  startedAt: "2026-10-10",
});
const READING = bookIn("reading", { currentPage: 75, startedAt: "2026-12-01" });
const REREADING = bookIn("rereading", { currentPage: 30, startedAt: "2026-12-10" });
const WANTED_WITH_PAGE = bookIn("want_to_read", { currentPage: 42 });
const WANTED = bookIn("want_to_read", {});

function editValues(book: FormBook): ReadingStatusFormValues {
  return initialReadingStatusValues({ book, intent: "editStatus", today: TODAY });
}

describe("initialReadingStatusValues", () => {
  it("starts a reread today from an empty page", () => {
    expect(
      initialReadingStatusValues({ book: FINISHED, intent: "reread", today: TODAY }),
    ).toMatchObject({ currentPage: 0, date: TODAY, status: "rereading" });
  });

  it("starts reading today from the page saved earlier", () => {
    expect(
      initialReadingStatusValues({ book: WANTED_WITH_PAGE, intent: "start", today: TODAY }),
    ).toMatchObject({ currentPage: 42, date: TODAY, status: "reading" });
  });

  it("returns to an abandoned book by continuing from its saved page", () => {
    expect(
      initialReadingStatusValues({ book: ABANDONED, intent: "return", today: TODAY }),
    ).toMatchObject({ currentPage: 120, status: "reading" });
  });

  it.each<{ page: number; status: ReadingStatus }>([
    { page: 120, status: "reading" },
    { page: 0, status: "rereading" },
  ])("puts an abandoned book returned as $status on page $page", ({ page, status }) => {
    expect(defaultReadingPage({ book: ABANDONED, status })).toBe(page);
  });

  it("keeps a resumed book paused until the reader chooses how to resume", () => {
    const values = initialReadingStatusValues({ book: PAUSED, intent: "resume", today: TODAY });

    expect(values.status).toBe("paused");
    expect(readingStatusChoice("resume")).toBe("resumeMode");
  });
});

describe("readingResetPlan", () => {
  it("lists only the fields that hold a value", () => {
    const plan = readingResetPlan({ progress: FINISHED.readingProgress, status: "want_to_read" });

    expect([...(plan?.clearedFields ?? [])].sort()).toEqual([
      "finishedAt",
      "impression",
      "rating",
      "startedAt",
    ]);
    expect([...(plan?.losses ?? [])].sort()).toEqual(["impression", "rating"]);
  });

  it.each<{ currentPage: Nullable<number>; savedPage: Nullable<number> }>([
    { currentPage: 42, savedPage: 42 },
    { currentPage: 0, savedPage: null },
    { currentPage: null, savedPage: null },
  ])(
    "offers a page reset for page $currentPage only when a page is saved",
    ({ currentPage, savedPage }) => {
      const plan = readingResetPlan({
        progress: { ...NO_PROGRESS, currentPage },
        status: "not_started",
      });

      expect(plan?.savedPage).toBe(savedPage);
    },
  );

  it("has nothing to reset for a book without progress", () => {
    expect(readingResetPlan({ progress: null, status: "want_to_read" })).toEqual({
      clearedFields: [],
      losses: [],
      savedPage: null,
    });
  });

  it("has no reset plan for a status that keeps the progress", () => {
    expect(readingResetPlan({ progress: FINISHED.readingProgress, status: "reading" })).toBeNull();
  });
});

describe("buildReadingStatusPayload", () => {
  it("confirms exactly the losses the reset plan shows", () => {
    const values: ReadingStatusFormValues = { ...editValues(FINISHED), status: "want_to_read" };
    const shown = readingResetPlan({ progress: FINISHED.readingProgress, status: values.status });

    const payload = buildReadingStatusPayload({ book: FINISHED, values });

    expect(payload.confirmedLosses).toEqual(shown?.losses);
    expect([...(payload.confirmedLosses ?? [])].sort()).toEqual(["impression", "rating"]);
  });

  it("confirms no loss when the book has no rating or impression", () => {
    const values: ReadingStatusFormValues = { ...editValues(READING), status: "not_started" };

    const payload = buildReadingStatusPayload({ book: READING, values });

    expect(payload).not.toHaveProperty("confirmedLosses");
  });

  it.each<{ book: FormBook; resetPage: boolean; resetProgress?: true; state: string }>([
    {
      book: WANTED_WITH_PAGE,
      resetPage: true,
      resetProgress: true,
      state: "box checked with a saved page",
    },
    { book: WANTED_WITH_PAGE, resetPage: false, state: "box clear with a saved page" },
    { book: WANTED, resetPage: true, state: "box checked without a saved page" },
  ])(
    "resets the progress only with a saved page and the box checked: $state",
    ({ book, resetPage, resetProgress }) => {
      const values: ReadingStatusFormValues = {
        ...editValues(book),
        resetPage,
        status: "not_started",
      };

      expect(buildReadingStatusPayload({ book, values }).resetProgress).toBe(resetProgress);
    },
  );

  it("sends an explicit null for a rating and an impression the reader cleared", () => {
    const values = { ...editValues(FINISHED), impression: "", rating: 0 };

    const payload = buildReadingStatusPayload({ book: FINISHED, values });

    expect(payload).toMatchObject({ impression: null, rating: null });
  });

  it("leaves an untouched page and rating out", () => {
    const values: ReadingStatusFormValues = { ...editValues(READING), status: "paused" };

    expect(buildReadingStatusPayload({ book: READING, values })).toEqual({
      date: editValues(READING).date,
      status: "paused",
    });
  });

  it("sends page 0 when the reader clears a saved page", () => {
    const values: ReadingStatusFormValues = { ...editValues(READING), currentPage: 0 };

    expect(buildReadingStatusPayload({ book: READING, values }).currentPage).toBe(0);
  });

  it("leaves the page out when it is 0", () => {
    const values: ReadingStatusFormValues = { ...editValues(WANTED), status: "reading" };

    const payload = buildReadingStatusPayload({ book: WANTED, values });

    expect(payload).not.toHaveProperty("currentPage");
  });
});

describe("hasReadingStatusChanges", () => {
  it.each([
    { book: FINISHED, state: "finished" },
    { book: ABANDONED, state: "abandoned" },
    { book: PAUSED, state: "paused" },
    { book: READING, state: "reading" },
  ])("sees no change in the untouched form of a $state book", ({ book }) => {
    expect(hasReadingStatusChanges({ book, today: TODAY, values: editValues(book) })).toBe(false);
  });

  it("sees no change in an impression typed under a status that does not save it", () => {
    const values = { ...editValues(PAUSED), impression: "Hidden draft" };

    expect(hasReadingStatusChanges({ book: PAUSED, today: TODAY, values })).toBe(false);
    expect(
      isReadingStatusDraftDirty({ book: PAUSED, openedStatus: "paused", today: TODAY, values }),
    ).toBe(true);
  });

  it("counts a checked page reset as a change", () => {
    const values = { ...editValues(WANTED_WITH_PAGE), resetPage: true };

    expect(hasReadingStatusChanges({ book: WANTED_WITH_PAGE, today: TODAY, values })).toBe(true);
  });

  it("counts a new page on a book that stays in reading as a change", () => {
    const values = { ...editValues(READING), currentPage: 80 };

    expect(hasReadingStatusChanges({ book: READING, today: TODAY, values })).toBe(true);
  });

  it.each([
    { book: READING, state: "reading" },
    { book: REREADING, state: "rereading" },
  ])("ignores a date edit on a book that stays $state", ({ book }) => {
    const values = { ...editValues(book), date: "2026-11-30" };

    expect(hasReadingStatusChanges({ book, today: TODAY, values })).toBe(false);
  });

  it("counts a date edit on a book that stays paused as a change", () => {
    const values = { ...editValues(PAUSED), date: "2026-11-30" };

    expect(hasReadingStatusChanges({ book: PAUSED, today: TODAY, values })).toBe(true);
  });
});

describe("readingFieldsFor", () => {
  it.each<ReadingStatus>(["reading", "rereading"])(
    "hides the date but keeps the page for a book that stays %s",
    (status) => {
      expect(readingFieldsFor({ current: status, status })).toMatchObject({
        currentPage: true,
        date: false,
      });
    },
  );

  it.each<{ current: ReadingStatus; status: ReadingStatus }>([
    { current: "paused", status: "reading" },
    { current: "finished", status: "rereading" },
    { current: "paused", status: "paused" },
  ])("asks for the date when a $current book is saved as $status", ({ current, status }) => {
    expect(readingFieldsFor({ current, status }).date).toBe(true);
  });
});
