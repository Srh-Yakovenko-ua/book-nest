import { describe, expect, it } from "vitest";

import type {
  BookDeletionObligations,
  BookDeletionSnapshot,
  TrashedBookStamp,
} from "./book-deletion.js";

import {
  collectDeleteBlockReasons,
  selectDeletableBookIds,
  toBookDeleteEligibility,
  toBookDeleteItemResult,
} from "./book-deletion.js";

const BOOK_ID = "11111111-1111-4111-8111-111111111111";

function activeBook(
  obligations: Partial<BookDeletionObligations> = {},
  id = BOOK_ID,
): BookDeletionSnapshot {
  return {
    hasActiveLoan: obligations.hasActiveLoan ?? false,
    hasActiveOrderItem: obligations.hasActiveOrderItem ?? false,
    id,
    state: "active",
  };
}

const FREE_BOOK = activeBook();

const LENT_BOOK = activeBook({ hasActiveLoan: true });

const ORDERED_BOOK = activeBook({ hasActiveOrderItem: true });

const TRASHED_BOOK: BookDeletionSnapshot = { id: BOOK_ID, state: "trashed" };

const TRASH_STAMP: TrashedBookStamp = {
  deletedAt: new Date("2026-12-19T10:15:00.000Z"),
  id: BOOK_ID,
  purgeAt: new Date("2027-01-18T10:15:00.000Z"),
};

describe("collectDeleteBlockReasons", () => {
  it("has no reasons for a book without live obligations", () => {
    expect(collectDeleteBlockReasons({ hasActiveLoan: false, hasActiveOrderItem: false })).toEqual(
      [],
    );
  });

  it("blocks on an active loan", () => {
    expect(collectDeleteBlockReasons({ hasActiveLoan: true, hasActiveOrderItem: false })).toEqual([
      "active_loan",
    ]);
  });

  it("blocks on an active delivery", () => {
    expect(collectDeleteBlockReasons({ hasActiveLoan: false, hasActiveOrderItem: true })).toEqual([
      "active_delivery",
    ]);
  });

  it("reports both reasons in schema order when the book is lent and on order", () => {
    expect(collectDeleteBlockReasons({ hasActiveLoan: true, hasActiveOrderItem: true })).toEqual([
      "active_loan",
      "active_delivery",
    ]);
  });
});

describe("selectDeletableBookIds", () => {
  it("keeps only active books without obligations", () => {
    const freeId = "22222222-2222-4222-8222-222222222222";
    const snapshots: BookDeletionSnapshot[] = [
      activeBook({ hasActiveLoan: true }, "33333333-3333-4333-8333-333333333333"),
      activeBook({}, freeId),
      activeBook({ hasActiveOrderItem: true }, "44444444-4444-4444-8444-444444444444"),
      { id: "55555555-5555-4555-8555-555555555555", state: "trashed" },
    ];

    expect(selectDeletableBookIds(snapshots)).toEqual([freeId]);
  });
});

describe("toBookDeleteEligibility", () => {
  it("marks a book without a snapshot as unavailable", () => {
    expect(toBookDeleteEligibility({ bookId: BOOK_ID, snapshot: undefined })).toEqual({
      bookId: BOOK_ID,
      status: "unavailable",
    });
  });

  it("marks an owned book already in the trash as unavailable", () => {
    expect(toBookDeleteEligibility({ bookId: BOOK_ID, snapshot: TRASHED_BOOK })).toEqual({
      bookId: BOOK_ID,
      status: "unavailable",
    });
  });

  it("marks an active book without obligations as eligible", () => {
    expect(toBookDeleteEligibility({ bookId: BOOK_ID, snapshot: FREE_BOOK })).toEqual({
      bookId: BOOK_ID,
      status: "eligible",
    });
  });

  it("marks a lent book as blocked by its active loan", () => {
    expect(toBookDeleteEligibility({ bookId: BOOK_ID, snapshot: LENT_BOOK })).toEqual({
      bookId: BOOK_ID,
      reasons: ["active_loan"],
      status: "blocked",
    });
  });

  it("marks an ordered book as blocked by its active delivery", () => {
    expect(toBookDeleteEligibility({ bookId: BOOK_ID, snapshot: ORDERED_BOOK })).toEqual({
      bookId: BOOK_ID,
      reasons: ["active_delivery"],
      status: "blocked",
    });
  });
});

describe("toBookDeleteItemResult", () => {
  it("reports a trashed book as deleted with the stamps the update returned", () => {
    expect(
      toBookDeleteItemResult({ bookId: BOOK_ID, snapshot: FREE_BOOK, trashed: TRASH_STAMP }),
    ).toEqual({
      bookId: BOOK_ID,
      deletedAt: "2026-12-19T10:15:00.000Z",
      purgeAt: "2027-01-18T10:15:00.000Z",
      status: "deleted",
    });
  });

  it("reports an owned book that was already in the trash as already_trashed", () => {
    expect(
      toBookDeleteItemResult({ bookId: BOOK_ID, snapshot: TRASHED_BOOK, trashed: undefined }),
    ).toEqual({ bookId: BOOK_ID, status: "already_trashed" });
  });

  it("reports a book with live obligations as blocked with every reason", () => {
    expect(
      toBookDeleteItemResult({
        bookId: BOOK_ID,
        snapshot: activeBook({ hasActiveLoan: true, hasActiveOrderItem: true }),
        trashed: undefined,
      }),
    ).toEqual({ bookId: BOOK_ID, reasons: ["active_loan", "active_delivery"], status: "blocked" });
  });

  it("reports an eligible book the update did not return as unavailable", () => {
    expect(
      toBookDeleteItemResult({ bookId: BOOK_ID, snapshot: FREE_BOOK, trashed: undefined }),
    ).toEqual({ bookId: BOOK_ID, status: "unavailable" });
  });

  it("reports a missing or foreign book as unavailable", () => {
    expect(
      toBookDeleteItemResult({ bookId: BOOK_ID, snapshot: undefined, trashed: undefined }),
    ).toEqual({ bookId: BOOK_ID, status: "unavailable" });
  });
});
