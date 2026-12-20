import { describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { ReadingGoalSyncService } from "../../reading-goals/index.js";
import type { BookDeletionSnapshot, TrashedBookStamp } from "../domain/book-deletion.js";
import type { BooksRepository } from "../infrastructure/books.repository.js";
import type { BulkBooksRepository } from "../infrastructure/bulk-books.repository.js";
import type { BookPurgeScheduler } from "./book-purge.scheduler.js";

import { fakeOf } from "../../../test/fake.js";
import { BookDeletionService } from "./book-deletion.service.js";

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_FREE = "11111111-1111-4111-8111-111111111111";
const BOOK_OTHER_FREE = "22222222-2222-4222-8222-222222222222";
const BOOK_LENT = "33333333-3333-4333-8333-333333333333";
const BOOK_ORDERED = "44444444-4444-4444-8444-444444444444";
const BOOK_TRASHED = "55555555-5555-4555-8555-555555555555";
const BOOK_MISSING = "66666666-6666-4666-8666-666666666666";

const TX = fakeOf<Prisma.TransactionClient>({});

const DELETED_AT = new Date("2026-12-19T10:15:00.000Z");
const PURGE_AT = new Date("2027-01-18T10:15:00.000Z");

function active(
  id: string,
  obligations: { hasActiveLoan?: boolean; hasActiveOrderItem?: boolean } = {},
): BookDeletionSnapshot {
  return {
    hasActiveLoan: obligations.hasActiveLoan ?? false,
    hasActiveOrderItem: obligations.hasActiveOrderItem ?? false,
    id,
    state: "active",
  };
}

function buildService({
  lockedSnapshots = [],
  previewSnapshots = [],
  syncBooks = vi.fn<ReadingGoalSyncService["syncBooks"]>().mockResolvedValue(undefined),
  trashed = [],
}: {
  lockedSnapshots?: BookDeletionSnapshot[];
  previewSnapshots?: BookDeletionSnapshot[];
  syncBooks?: ReadingGoalSyncService["syncBooks"];
  trashed?: TrashedBookStamp[];
} = {}) {
  const events: string[] = [];
  const acquireUserQueueLock = vi.fn<BooksRepository["acquireUserQueueLock"]>(() => {
    events.push("queue-lock");
    return Promise.resolve();
  });
  const lockDeletionSnapshots = vi.fn<BulkBooksRepository["lockDeletionSnapshots"]>(() => {
    events.push("lock-snapshots");
    return Promise.resolve(lockedSnapshots);
  });
  const trashActiveBooks = vi.fn<BulkBooksRepository["trashActiveBooks"]>(() => {
    events.push("trash");
    return Promise.resolve(trashed);
  });
  const findDeletionSnapshots = vi
    .fn<BulkBooksRepository["findDeletionSnapshots"]>()
    .mockResolvedValue(previewSnapshots);
  const sync = vi.fn<ReadingGoalSyncService["syncBooks"]>(async (input) => {
    events.push("sync");
    await syncBooks(input);
  });
  const scheduleMany = vi.fn<BookPurgeScheduler["scheduleMany"]>(() => {
    events.push("schedule");
    return Promise.resolve();
  });
  const run = async <T>(work: (client: Prisma.TransactionClient) => Promise<T>): Promise<T> => {
    const result = await work(TX);
    events.push("commit");
    return result;
  };

  const service = new BookDeletionService(
    fakeOf<BulkBooksRepository>({ findDeletionSnapshots, lockDeletionSnapshots, trashActiveBooks }),
    fakeOf<BooksRepository>({ acquireUserQueueLock }),
    fakeOf<ReadingGoalSyncService>({ syncBooks: sync }),
    fakeOf<BookPurgeScheduler>({ scheduleMany }),
    fakeOf<TransactionRunner>({ run }),
  );

  return {
    acquireUserQueueLock,
    events,
    findDeletionSnapshots,
    lockDeletionSnapshots,
    scheduleMany,
    service,
    sync,
    trashActiveBooks,
  };
}

function stamped(id: string): TrashedBookStamp {
  return { deletedAt: DELETED_AT, id, purgeAt: PURGE_AT };
}

describe("BookDeletionService.deleteBooks", () => {
  it("takes the queue lock, then the row locks, then trashes inside one transaction before scheduling", async () => {
    const { events, service } = buildService({
      lockedSnapshots: [active(BOOK_FREE)],
      trashed: [stamped(BOOK_FREE)],
    });

    await service.deleteBooks({ bookIds: [BOOK_FREE], userId: USER_ID });

    expect(events).toEqual(["queue-lock", "lock-snapshots", "trash", "sync", "commit", "schedule"]);
  });

  it("locks the requested books once each, in request order, inside the transaction", async () => {
    const { acquireUserQueueLock, lockDeletionSnapshots, service } = buildService();

    await service.deleteBooks({
      bookIds: [BOOK_OTHER_FREE, BOOK_FREE, BOOK_OTHER_FREE],
      userId: USER_ID,
    });

    expect(acquireUserQueueLock).toHaveBeenCalledWith(USER_ID, TX);
    expect(lockDeletionSnapshots).toHaveBeenCalledWith(
      { bookIds: [BOOK_OTHER_FREE, BOOK_FREE], userId: USER_ID },
      TX,
    );
  });

  it("asks the repository to trash only the books the locked snapshots allow", async () => {
    const { service, trashActiveBooks } = buildService({
      lockedSnapshots: [
        active(BOOK_FREE),
        active(BOOK_LENT, { hasActiveLoan: true }),
        active(BOOK_ORDERED, { hasActiveOrderItem: true }),
        { id: BOOK_TRASHED, state: "trashed" },
        active(BOOK_OTHER_FREE),
      ],
    });

    await service.deleteBooks({
      bookIds: [BOOK_FREE, BOOK_LENT, BOOK_ORDERED, BOOK_TRASHED, BOOK_OTHER_FREE, BOOK_MISSING],
      userId: USER_ID,
    });

    expect(trashActiveBooks).toHaveBeenCalledWith(
      {
        bookIds: [BOOK_FREE, BOOK_OTHER_FREE],
        stamp: { deletedAt: expect.any(Date), purgeAt: expect.any(Date) },
        userId: USER_ID,
      },
      TX,
    );
  });

  it("reports every requested book in request order with duplicates removed", async () => {
    const { service } = buildService({
      lockedSnapshots: [
        active(BOOK_FREE),
        active(BOOK_LENT, { hasActiveLoan: true }),
        { id: BOOK_TRASHED, state: "trashed" },
      ],
      trashed: [stamped(BOOK_FREE)],
    });

    const result = await service.deleteBooks({
      bookIds: [BOOK_MISSING, BOOK_TRASHED, BOOK_LENT, BOOK_FREE, BOOK_MISSING],
      userId: USER_ID,
    });

    expect(result).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK_MISSING, status: "unavailable" },
        { bookId: BOOK_TRASHED, status: "already_trashed" },
        { bookId: BOOK_LENT, reasons: ["active_loan"], status: "blocked" },
        {
          bookId: BOOK_FREE,
          deletedAt: "2026-12-19T10:15:00.000Z",
          purgeAt: "2027-01-18T10:15:00.000Z",
          status: "deleted",
        },
      ],
    });
  });

  it("counts, syncs and schedules only the books the update returned, not every candidate", async () => {
    const { scheduleMany, service, sync } = buildService({
      lockedSnapshots: [active(BOOK_FREE), active(BOOK_OTHER_FREE)],
      trashed: [stamped(BOOK_OTHER_FREE)],
    });

    const result = await service.deleteBooks({
      bookIds: [BOOK_FREE, BOOK_OTHER_FREE],
      userId: USER_ID,
    });

    expect(result.affected).toBe(1);
    expect(result.items).toEqual([
      { bookId: BOOK_FREE, status: "unavailable" },
      expect.objectContaining({ bookId: BOOK_OTHER_FREE, status: "deleted" }),
    ]);
    expect(sync).toHaveBeenCalledWith({ bookIds: [BOOK_OTHER_FREE], client: TX, userId: USER_ID });
    expect(scheduleMany).toHaveBeenCalledWith({ bookIds: [BOOK_OTHER_FREE], userId: USER_ID });
  });

  it("schedules no purge when the transaction fails", async () => {
    const { scheduleMany, service } = buildService({
      lockedSnapshots: [active(BOOK_FREE)],
      syncBooks: vi
        .fn<ReadingGoalSyncService["syncBooks"]>()
        .mockRejectedValue(new Error("sync failed")),
      trashed: [stamped(BOOK_FREE)],
    });

    await expect(service.deleteBooks({ bookIds: [BOOK_FREE], userId: USER_ID })).rejects.toThrow(
      "sync failed",
    );
    expect(scheduleMany).not.toHaveBeenCalled();
  });

  it("neither syncs goals nor schedules purges when nothing was trashed", async () => {
    const { scheduleMany, service, sync } = buildService({
      lockedSnapshots: [active(BOOK_LENT, { hasActiveLoan: true })],
    });

    const result = await service.deleteBooks({ bookIds: [BOOK_LENT], userId: USER_ID });

    expect(result).toEqual({
      affected: 0,
      items: [{ bookId: BOOK_LENT, reasons: ["active_loan"], status: "blocked" }],
    });
    expect(sync).not.toHaveBeenCalled();
    expect(scheduleMany).not.toHaveBeenCalled();
  });
});

describe("BookDeletionService.preview", () => {
  it("reads snapshots for the deduplicated ids without taking locks", async () => {
    const { findDeletionSnapshots, lockDeletionSnapshots, service } = buildService();

    await service.preview({ bookIds: [BOOK_FREE, BOOK_LENT, BOOK_FREE], userId: USER_ID });

    expect(findDeletionSnapshots).toHaveBeenCalledWith({
      bookIds: [BOOK_FREE, BOOK_LENT],
      userId: USER_ID,
    });
    expect(lockDeletionSnapshots).not.toHaveBeenCalled();
  });

  it("classifies each requested book in request order", async () => {
    const { service } = buildService({
      previewSnapshots: [
        active(BOOK_FREE),
        active(BOOK_ORDERED, { hasActiveOrderItem: true }),
        { id: BOOK_TRASHED, state: "trashed" },
      ],
    });

    const result = await service.preview({
      bookIds: [BOOK_TRASHED, BOOK_ORDERED, BOOK_MISSING, BOOK_FREE],
      userId: USER_ID,
    });

    expect(result).toEqual({
      items: [
        { bookId: BOOK_TRASHED, status: "unavailable" },
        { bookId: BOOK_ORDERED, reasons: ["active_delivery"], status: "blocked" },
        { bookId: BOOK_MISSING, status: "unavailable" },
        { bookId: BOOK_FREE, status: "eligible" },
      ],
    });
  });
});
