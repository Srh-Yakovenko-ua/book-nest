import type { Nullable, ReadingLossField } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { ReadingChangePatch } from "../infrastructure/books.repository.js";
import type { ProtectedReadingValues, RequestedReadingValues } from "./reading-loss.js";

import { listReadingLosses, listUnconfirmedLosses } from "./reading-loss.js";

const RESET_PATCH: ReadingChangePatch = {
  book: { readingStatus: "want_to_read" },
  progress: {
    abandonedAt: null,
    finishedAt: null,
    impression: null,
    note: null,
    pausedAt: null,
    rating: null,
    startedAt: null,
  },
};

const PAUSE_PATCH: ReadingChangePatch = {
  book: { readingStatus: "paused" },
  progress: {
    abandonedAt: null,
    finishedAt: null,
    note: null,
    pausedAt: new Date("2026-07-07T00:00:00.000Z"),
  },
};

const RERATE_PATCH: ReadingChangePatch = {
  book: { readingStatus: "finished" },
  progress: { impression: "Better on reread", rating: 9 },
};

const RATED: ProtectedReadingValues = { impression: "Loved the ending", rating: 8 };

describe("listReadingLosses", () => {
  it.each<{
    case: string;
    existing: Nullable<ProtectedReadingValues>;
    expected: ReadingLossField[];
    patch: ReadingChangePatch;
    requested: RequestedReadingValues;
  }>([
    {
      case: "a reset clears a saved rating and impression",
      existing: RATED,
      expected: ["impression", "rating"],
      patch: RESET_PATCH,
      requested: {},
    },
    {
      case: "a reset clears only the impression that was saved",
      existing: { impression: "Loved the ending", rating: null },
      expected: ["impression"],
      patch: RESET_PATCH,
      requested: {},
    },
    {
      case: "a reset of a book with nothing saved",
      existing: { impression: null, rating: null },
      expected: [],
      patch: RESET_PATCH,
      requested: {},
    },
    {
      case: "a book without a progress row",
      existing: null,
      expected: [],
      patch: RESET_PATCH,
      requested: {},
    },
    {
      case: "a reset that still reports an explicit null rating in the request",
      existing: RATED,
      expected: ["impression", "rating"],
      patch: RESET_PATCH,
      requested: { rating: null },
    },
    {
      case: "a reset that still reports an explicit null rating and impression in the request",
      existing: RATED,
      expected: ["impression", "rating"],
      patch: RESET_PATCH,
      requested: { impression: null, rating: null },
    },
    {
      case: "an explicit null rating on a finished book without a reset",
      existing: RATED,
      expected: [],
      patch: { book: { readingStatus: "finished" }, progress: { rating: null } },
      requested: { rating: null },
    },
    {
      case: "a patch that leaves rating and impression alone",
      existing: RATED,
      expected: [],
      patch: PAUSE_PATCH,
      requested: {},
    },
    {
      case: "a patch that replaces them with new values",
      existing: RATED,
      expected: [],
      patch: RERATE_PATCH,
      requested: { impression: "Better on reread", rating: 9 },
    },
  ])("reports $expected for $case", ({ existing, expected, patch, requested }) => {
    const losses = listReadingLosses({ existing, patch, requested });

    expect([...losses].sort()).toEqual(expected);
  });
});

describe("listUnconfirmedLosses", () => {
  it.each<{
    confirmed: ReadingLossField[];
    expected: ReadingLossField[];
    losses: ReadingLossField[];
  }>([
    { confirmed: [], expected: ["impression", "rating"], losses: ["impression", "rating"] },
    { confirmed: ["rating"], expected: ["impression"], losses: ["impression", "rating"] },
    { confirmed: ["impression"], expected: ["rating"], losses: ["impression", "rating"] },
    { confirmed: ["rating", "impression"], expected: [], losses: ["impression", "rating"] },
    { confirmed: ["rating"], expected: [], losses: [] },
  ])(
    "leaves $expected unconfirmed when $confirmed of $losses are confirmed",
    ({ confirmed, expected, losses }) => {
      expect(listUnconfirmedLosses({ confirmed, losses })).toEqual(expected);
    },
  );
});
