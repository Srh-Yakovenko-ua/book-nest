import { describe, expect, it } from "vitest";

import { makeBookView } from "../components/book-details.fixtures";
import {
  bulkAsRequested,
  bulkItemsReport,
  unconfirmedBulkReport,
  unconfirmedBulkResult,
} from "./bulk-result";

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
      counts: {
        alreadyAsRequested: 0,
        failed: 1,
        skipped: 2,
        succeeded: 1,
        total: 5,
        unknown: 1,
      },
      failedIds: [BOOK.failed],
      settledIds: [BOOK.changed, BOOK.gone],
    });
  });

  it("returns nothing to report when the server sends only a count", () => {
    expect(bulkItemsReport({ bookIds: [BOOK.changed], result: { affected: 1 } })).toBeNull();
  });
});

describe("a bulk write without an answer", () => {
  const bookIds = [BOOK.alreadySet, BOOK.unanswered];

  it("never counts a book in the wanted state as changed by this write", () => {
    expect(unconfirmedBulkReport({ asRequestedIds: [BOOK.alreadySet], bookIds })).toEqual({
      counts: {
        alreadyAsRequested: 1,
        failed: 0,
        skipped: 0,
        succeeded: 0,
        total: 2,
        unknown: 1,
      },
      failedIds: [],
      settledIds: [BOOK.alreadySet],
    });
  });

  it("tells its caller that nothing is confirmed", () => {
    expect(unconfirmedBulkResult(bookIds)).toEqual({
      affected: 0,
      items: [
        { bookId: BOOK.alreadySet, outcome: "unknown" },
        { bookId: BOOK.unanswered, outcome: "unknown" },
      ],
    });
  });
});

describe("bulkAsRequested", () => {
  it("recognizes a cleared ownership status only on books without one", () => {
    const isCleared = bulkAsRequested.ownership("none");

    expect(isCleared(makeBookView({ ownershipStatus: "none" }))).toBe(true);
    expect(isCleared(makeBookView({ ownershipStatus: "owned" }))).toBe(false);
  });

  it("proves a tag change only when the book carries every requested tag", () => {
    const book = makeBookView({ tags: [{ color: "sky", id: "tag-1", name: "класика" }] });

    expect(bulkAsRequested.tagged(["класика"])(book)).toBe(true);
    expect(bulkAsRequested.tagged(["класика", "подарунок"])(book)).toBe(false);
  });
});
