import { describe, expect, it } from "vitest";

import type {
  CreateReadingProgressData,
  ReadingChangePatch,
} from "../infrastructure/books.repository.js";

import { isReadingChangeNoop } from "./reading-change-noop.js";

const PAUSED_AT = "2026-07-07T00:00:00.000Z";
const STARTED_AT = new Date("2026-01-10T00:00:00.000Z");

function pausedPatch(overrides: Partial<CreateReadingProgressData> = {}): ReadingChangePatch {
  return {
    book: { readingStatus: "paused" },
    progress: {
      abandonedAt: null,
      finishedAt: null,
      note: null,
      pausedAt: new Date(PAUSED_AT),
      ...overrides,
    },
  };
}

function savedProgress(
  overrides: Partial<CreateReadingProgressData> = {},
): CreateReadingProgressData {
  return {
    abandonedAt: null,
    currentPage: 120,
    finishedAt: null,
    impression: "Slow start",
    lastProgressUpdateAt: null,
    note: null,
    pausedAt: new Date(PAUSED_AT),
    rating: 7,
    startedAt: STARTED_AT,
    ...overrides,
  };
}

describe("isReadingChangeNoop", () => {
  it("treats a repeat of the saved status and fields as a no-op", () => {
    expect(
      isReadingChangeNoop({
        currentStatus: "paused",
        patch: pausedPatch(),
        progress: savedProgress(),
      }),
    ).toBe(true);
  });

  it("treats a progress-only patch with unchanged fields as a no-op", () => {
    expect(
      isReadingChangeNoop({
        currentStatus: "paused",
        patch: { book: null, progress: { currentPage: 120 } },
        progress: savedProgress(),
      }),
    ).toBe(true);
  });

  it("applies a change to a different status even when no field moves", () => {
    expect(
      isReadingChangeNoop({
        currentStatus: "reading",
        patch: pausedPatch(),
        progress: savedProgress(),
      }),
    ).toBe(false);
  });

  it.each([
    { field: "pausedAt", patch: pausedPatch({ pausedAt: new Date("2026-07-06T00:00:00.000Z") }) },
    { field: "rating", patch: pausedPatch({ rating: 8 }) },
    { field: "currentPage", patch: pausedPatch({ currentPage: 121 }) },
    { field: "note", patch: pausedPatch({ note: "Too slow for summer" }) },
    { field: "impression", patch: pausedPatch({ impression: null }) },
    { field: "reset page", patch: pausedPatch({ currentPage: null }) },
  ])("applies a same-status change to $field", ({ patch }) => {
    expect(isReadingChangeNoop({ currentStatus: "paused", patch, progress: savedProgress() })).toBe(
      false,
    );
  });

  it("treats a missing progress row as all fields null", () => {
    expect(
      isReadingChangeNoop({
        currentStatus: "want_to_read",
        patch: {
          book: { readingStatus: "want_to_read" },
          progress: { currentPage: null, rating: null, startedAt: null },
        },
        progress: null,
      }),
    ).toBe(true);
  });

  it("applies a field set on a book that has no progress row yet", () => {
    expect(
      isReadingChangeNoop({
        currentStatus: "reading",
        patch: { book: { readingStatus: "reading" }, progress: { startedAt: STARTED_AT } },
        progress: null,
      }),
    ).toBe(false);
  });
});
