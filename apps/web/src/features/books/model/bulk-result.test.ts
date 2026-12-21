import { describe, expect, it } from "vitest";

import { makeBookView } from "../components/book-details.fixtures";
import { bulkApplied, bulkItemsReport, verifiedBulkResult } from "./bulk-result";

const BOOK = {
  alreadySet: "aaaaaaaa-aaaa-4aaa-8aaa-000000000002",
  changed: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
  failed: "aaaaaaaa-aaaa-4aaa-8aaa-000000000004",
  gone: "aaaaaaaa-aaaa-4aaa-8aaa-000000000003",
  unanswered: "aaaaaaaa-aaaa-4aaa-8aaa-000000000005",
} as const;

describe("bulkItemsReport", () => {
  it("counts every requested book once and settles only changed and unavailable books", () => {
    const report = bulkItemsReport({
      bookIds: [BOOK.changed, BOOK.alreadySet, BOOK.gone, BOOK.failed, BOOK.unanswered],
      result: {
        affected: 1,
        items: [
          { bookId: BOOK.changed, outcome: "succeeded" },
          { bookId: BOOK.alreadySet, outcome: "skipped", reasonCode: "already_set" },
          { bookId: BOOK.gone, outcome: "skipped", reasonCode: "unavailable" },
          { bookId: BOOK.failed, outcome: "failed" },
        ],
      },
    });

    expect(report).toEqual({
      counts: { failed: 1, skipped: 2, succeeded: 1, total: 5, unknown: 1 },
      failedIds: [BOOK.failed],
      settledIds: [BOOK.changed, BOOK.gone],
    });
  });

  it("returns nothing to report when the server sends only a count", () => {
    expect(bulkItemsReport({ bookIds: [BOOK.changed], result: { affected: 1 } })).toBeNull();
  });
});

describe("verifiedBulkResult", () => {
  it("never calls a book failed when the read could not prove the change", () => {
    expect(
      verifiedBulkResult({
        appliedIds: [BOOK.changed],
        bookIds: [BOOK.changed, BOOK.unanswered],
      }),
    ).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK.changed, outcome: "succeeded" },
        { bookId: BOOK.unanswered, outcome: "unknown" },
      ],
    });
  });
});

describe("bulkApplied", () => {
  it("proves a tag change only when the book carries every requested tag", () => {
    const book = makeBookView({ tags: [{ color: "sky", id: "tag-1", name: "класика" }] });

    expect(bulkApplied.tagged(["класика"])(book)).toBe(true);
    expect(bulkApplied.tagged(["класика", "подарунок"])(book)).toBe(false);
  });
});
