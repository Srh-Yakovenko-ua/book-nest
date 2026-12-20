import { describe, expect, it } from "vitest";

import { restoreTally } from "./book-delete";

describe("restoreTally", () => {
  it("counts each outcome into its group", () => {
    const outcomes = [
      "restored",
      "unknown",
      "restored",
      "rejected",
      "alreadyActive",
      "seriesNumberTaken",
      "unknown",
      "stale",
      "restored",
      "unavailable",
    ] as const;

    expect(restoreTally(outcomes)).toEqual({
      alreadyActive: 1,
      failed: 4,
      restored: 3,
      unknown: 2,
    });
  });

  it("never counts a book that was already active as restored", () => {
    expect(restoreTally(["alreadyActive", "alreadyActive"])).toEqual({
      alreadyActive: 2,
      failed: 0,
      restored: 0,
      unknown: 0,
    });
  });

  it.each(["rejected", "seriesNumberTaken", "stale", "unavailable"] as const)(
    "counts %s as failed",
    (outcome) => {
      expect(restoreTally([outcome])).toEqual({
        alreadyActive: 0,
        failed: 1,
        restored: 0,
        unknown: 0,
      });
    },
  );

  it("counts nothing when no restore ran", () => {
    expect(restoreTally([])).toEqual({ alreadyActive: 0, failed: 0, restored: 0, unknown: 0 });
  });
});
