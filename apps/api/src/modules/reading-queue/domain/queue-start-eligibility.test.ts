import { describe, expect, it } from "vitest";

import { isStartableFromQueue } from "./queue-start-eligibility.js";

describe("isStartableFromQueue", () => {
  it.each(["not_started", "want_to_read"] as const)("starts a queued %s book", (readingStatus) => {
    expect(isStartableFromQueue(readingStatus)).toBe(true);
  });

  it.each(["reading", "rereading", "paused", "finished", "dnf"] as const)(
    "refuses to start a queued %s book",
    (readingStatus) => {
      expect(isStartableFromQueue(readingStatus)).toBe(false);
    },
  );
});
