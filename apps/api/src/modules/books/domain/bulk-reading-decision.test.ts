import type { Nullable, ReadingStatus } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { BulkReadingSnapshot } from "./bulk-reading-decision.js";

import { decideBulkReadingChange } from "./bulk-reading-decision.js";

const DATE = "2026-07-07";
const STARTED_AT = new Date("2026-03-01T00:00:00.000Z");

type StatusPair = { current: ReadingStatus; target: ReadingStatus };

function snapshot(
  readingStatus: ReadingStatus,
  progress: Nullable<Partial<NonNullable<BulkReadingSnapshot["progress"]>>> = {},
): BulkReadingSnapshot {
  return {
    activeCycle: null,
    pagesCount: 320,
    progress:
      progress === null
        ? null
        : { impression: null, rating: null, startedAt: STARTED_AT, ...progress },
    readingStatus,
  };
}

describe("decideBulkReadingChange skips", () => {
  it.each(["not_started", "want_to_read", "reading", "paused", "finished", "dnf"] as const)(
    "skips a book already at %s",
    (status) => {
      const decision = decideBulkReadingChange({
        date: DATE,
        snapshot: snapshot(status),
        target: status,
      });

      expect(decision).toEqual({ outcome: "skip", reason: "same-status" });
    },
  );

  it.each([
    { current: "paused", target: "reading" },
    { current: "paused", target: "rereading" },
    { current: "finished", target: "reading" },
    { current: "finished", target: "rereading" },
    { current: "dnf", target: "reading" },
    { current: "dnf", target: "rereading" },
  ] satisfies StatusPair[])(
    "skips $current to $target because resuming or rereading needs a per-book choice",
    ({ current, target }) => {
      const decision = decideBulkReadingChange({
        date: DATE,
        snapshot: snapshot(current),
        target,
      });

      expect(decision).toEqual({ outcome: "skip", reason: "ambiguous-cycle" });
    },
  );

  it.each([
    { current: "reading", progress: { rating: 8 }, target: "not_started" },
    { current: "finished", progress: { impression: "Loved it" }, target: "want_to_read" },
    { current: "dnf", progress: { impression: "Dragged", rating: 3 }, target: "not_started" },
  ] satisfies {
    current: ReadingStatus;
    progress: { impression?: string; rating?: number };
    target: ReadingStatus;
  }[])(
    "skips $current to $target when it would clear a saved rating or impression",
    ({ current, progress, target }) => {
      const decision = decideBulkReadingChange({
        date: DATE,
        snapshot: snapshot(current, progress),
        target,
      });

      expect(decision).toEqual({ outcome: "skip", reason: "protected-loss" });
    },
  );
});

describe("decideBulkReadingChange with an open cycle", () => {
  const openCycle = (startedOn: string): BulkReadingSnapshot => ({
    ...snapshot("reading"),
    activeCycle: {
      endedAt: null,
      finishedAt: null,
      id: "33333333-3333-4333-8333-333333333301",
      startedAt: new Date(`${startedOn}T00:00:00.000Z`),
      state: "active",
    },
  });

  it.each(["finished", "dnf", "not_started", "want_to_read"] as const)(
    "closes a cycle started today but not one that starts tomorrow when moving to %s",
    (target) => {
      const startsToday = openCycle("2026-07-07");
      const startsTomorrow = openCycle("2026-07-08");

      expect(decideBulkReadingChange({ date: DATE, snapshot: startsToday, target })).toMatchObject({
        outcome: "apply",
      });
      expect(decideBulkReadingChange({ date: DATE, snapshot: startsTomorrow, target })).toEqual({
        outcome: "skip",
        reason: "cycle-not-started",
      });
    },
  );

  it("still pauses a cycle that starts later, because the cycle stays open", () => {
    expect(
      decideBulkReadingChange({
        date: DATE,
        snapshot: openCycle("2026-07-08"),
        target: "paused",
      }),
    ).toMatchObject({ outcome: "apply" });
  });
});

describe("decideBulkReadingChange applies", () => {
  it.each([
    { current: "reading", target: "finished" },
    { current: "reading", target: "paused" },
    { current: "reading", target: "dnf" },
    { current: "reading", target: "rereading" },
    { current: "paused", target: "finished" },
    { current: "reading", target: "not_started" },
    { current: "finished", target: "want_to_read" },
  ] satisfies StatusPair[])("applies $current to $target", ({ current, target }) => {
    const decision = decideBulkReadingChange({
      date: DATE,
      snapshot: snapshot(current),
      target,
    });

    expect(decision).toMatchObject({
      outcome: "apply",
      patch: { book: { readingStatus: target } },
    });
  });

  it("keeps a saved rating when finishing a book in bulk", () => {
    const decision = decideBulkReadingChange({
      date: DATE,
      snapshot: snapshot("reading", { impression: "Loved it", rating: 8 }),
      target: "finished",
    });

    expect(decision).toMatchObject({ outcome: "apply" });
    expect(decision).not.toHaveProperty(["patch", "progress", "rating"]);
  });

  it.each(["not_started", "want_to_read"] as const)(
    "starts a %s book without progress on the bulk date",
    (current) => {
      const decision = decideBulkReadingChange({
        date: DATE,
        snapshot: snapshot(current, null),
        target: "reading",
      });

      expect(decision).toMatchObject({
        outcome: "apply",
        patch: {
          book: { readingStatus: "reading" },
          progress: { startedAt: new Date("2026-07-07T00:00:00.000Z") },
        },
      });
    },
  );
});
