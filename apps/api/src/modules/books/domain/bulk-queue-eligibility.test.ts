import { describe, expect, it } from "vitest";

import { canBulkAddToReadingQueue } from "./bulk-queue-eligibility.js";

describe("canBulkAddToReadingQueue", () => {
  it.each(["not_started", "want_to_read", "paused"] as const)(
    "adds an unqueued %s book",
    (readingStatus) => {
      expect(canBulkAddToReadingQueue({ queuePosition: null, readingStatus })).toBe(true);
    },
  );

  it.each(["finished", "dnf", "reading", "rereading"] as const)(
    "skips an unqueued %s book",
    (readingStatus) => {
      expect(canBulkAddToReadingQueue({ queuePosition: null, readingStatus })).toBe(false);
    },
  );

  it.each(["not_started", "want_to_read", "paused"] as const)(
    "skips a %s book that already holds a queue position",
    (readingStatus) => {
      expect(canBulkAddToReadingQueue({ queuePosition: 3, readingStatus })).toBe(false);
    },
  );
});
