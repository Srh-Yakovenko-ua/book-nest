import type { BookView, Nullable, ReadingQueueQuery, ReadingStatus } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import type {
  BookAccessService,
  BookReadingService,
  BookViewAssembler,
  BookWithRelations,
} from "../../books/index.js";
import type { UserSettingsContextService } from "../../profile/index.js";
import type { ReadingQueueRepository } from "../infrastructure/reading-queue.repository.js";

import { ConflictError, NotFoundError, ValidationError } from "../../../core/exceptions/errors.js";
import { fakeOf } from "../../../test/fake.js";
import { ReadingQueueService } from "./reading-queue.service.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const BOOK_ID = "22222222-2222-4222-8222-222222222222";

type QueueRow = { id: string; pagesCount: Nullable<number>; queuePosition: Nullable<number> };

function buildService(
  rows: QueueRow[],
  queuedCount: number = rows.length,
): {
  listQueue: ReturnType<typeof vi.fn>;
  service: ReadingQueueService;
  viewOf: ReturnType<typeof vi.fn>;
} {
  const listQueue = vi.fn().mockResolvedValue(rows);
  const count = vi.fn().mockResolvedValue(queuedCount);
  const viewOf = vi.fn((book: QueueRow): BookView =>
    fakeOf<BookView>({ id: book.id, pagesCount: book.pagesCount }),
  );
  const repository = fakeOf<ReadingQueueRepository>({ count, listQueue });
  const assembler = fakeOf<BookViewAssembler>({ forUser: vi.fn().mockResolvedValue(viewOf) });
  const bookAccess = fakeOf<BookAccessService>();
  const transactionRunner = fakeOf<TransactionRunner>();
  const service = new ReadingQueueService(
    bookAccess,
    fakeOf<BookReadingService>(),
    assembler,
    repository,
    transactionRunner,
    fakeOf<UserSettingsContextService>({ calendarDay: vi.fn() }),
  );
  return { listQueue, service, viewOf };
}

describe("ReadingQueueService.getQueue", () => {
  it("maps repository rows to queue items preserving order with each book position and assembled view", async () => {
    const { service } = buildService([
      { id: "book-a", pagesCount: 100, queuePosition: 2 },
      { id: "book-b", pagesCount: 250, queuePosition: 5 },
      { id: "book-c", pagesCount: 50, queuePosition: 9 },
    ]);

    const result = await service.getQueue(USER_ID);

    expect(result.items).toEqual([
      { book: { id: "book-a", pagesCount: 100 }, position: 2 },
      { book: { id: "book-b", pagesCount: 250 }, position: 5 },
      { book: { id: "book-c", pagesCount: 50 }, position: 9 },
    ]);
  });

  it("sets count to the number of queued items", async () => {
    const { service } = buildService([
      { id: "book-a", pagesCount: 100, queuePosition: 1 },
      { id: "book-b", pagesCount: 250, queuePosition: 2 },
    ]);

    const result = await service.getQueue(USER_ID);

    expect(result.count).toBe(2);
  });

  it("sums pagesCount across items treating a null pagesCount as zero", async () => {
    const { service } = buildService([
      { id: "book-a", pagesCount: 120, queuePosition: 1 },
      { id: "book-b", pagesCount: null, queuePosition: 2 },
      { id: "book-c", pagesCount: 30, queuePosition: 3 },
    ]);

    const result = await service.getQueue(USER_ID);

    expect(result.totalPagesCount).toBe(150);
  });

  it("returns an empty queue view when no books are queued", async () => {
    const { service } = buildService([]);

    const result = await service.getQueue(USER_ID);

    expect(result).toEqual({ count: 0, items: [], totalCount: 0, totalPagesCount: 0 });
  });

  it("reports the unfiltered queue size as totalCount when a filter narrows the items", async () => {
    const { service } = buildService([{ id: "book-a", pagesCount: 100, queuePosition: 2 }], 7);

    const result = await service.getQueue(USER_ID, { q: "dune" });

    expect(result).toMatchObject({ count: 1, totalCount: 7 });
  });

  it("requests the queue for the passed user id", async () => {
    const { listQueue, service } = buildService([]);

    await service.getQueue(USER_ID);

    expect(listQueue).toHaveBeenCalledWith(USER_ID, undefined);
  });

  it("passes the query through to the repository listing", async () => {
    const { listQueue, service } = buildService([]);
    const query: ReadingQueueQuery = { q: "dune", status: ["reading"] };

    await service.getQueue(USER_ID, query);

    expect(listQueue).toHaveBeenCalledWith(USER_ID, query);
  });
});

function buildAddToQueueService(): {
  acquireUserQueueLock: ReturnType<typeof vi.fn>;
  count: ReturnType<typeof vi.fn>;
  findOwnedByIdOrThrow: ReturnType<typeof vi.fn>;
  findQueueSlot: ReturnType<typeof vi.fn>;
  listQueue: ReturnType<typeof vi.fn>;
  maxQueuePosition: ReturnType<typeof vi.fn>;
  service: ReadingQueueService;
  setPosition: ReturnType<typeof vi.fn>;
  shiftDownFrom: ReturnType<typeof vi.fn>;
  tx: Prisma.TransactionClient;
} {
  const tx = fakeOf<Prisma.TransactionClient>();
  const findOwnedByIdOrThrow = vi.fn();
  const maxQueuePosition = vi.fn().mockResolvedValue(0);
  const acquireUserQueueLock = vi.fn().mockResolvedValue(undefined);
  const findQueueSlot = vi.fn().mockResolvedValue(queueSlot(null, "want_to_read"));
  const count = vi.fn().mockResolvedValue(0);
  const shiftDownFrom = vi.fn().mockResolvedValue(undefined);
  const setPosition = vi.fn().mockResolvedValue(undefined);
  const listQueue = vi.fn().mockResolvedValue([]);
  const viewOf = vi.fn((book: QueueRow): BookView =>
    fakeOf<BookView>({ id: book.id, pagesCount: book.pagesCount }),
  );
  const run = <T>(fn: (client: Prisma.TransactionClient) => Promise<T>): Promise<T> => fn(tx);

  const bookAccess = fakeOf<BookAccessService>({ findOwnedByIdOrThrow, maxQueuePosition });
  const assembler = fakeOf<BookViewAssembler>({ forUser: vi.fn().mockResolvedValue(viewOf) });
  const repository = fakeOf<ReadingQueueRepository>({
    acquireUserQueueLock,
    count,
    findQueueSlot,
    listQueue,
    setPosition,
    shiftDownFrom,
  });
  const transactionRunner = fakeOf<TransactionRunner>({ run });

  const service = new ReadingQueueService(
    bookAccess,
    fakeOf<BookReadingService>(),
    assembler,
    repository,
    transactionRunner,
    fakeOf<UserSettingsContextService>({ calendarDay: vi.fn() }),
  );
  return {
    acquireUserQueueLock,
    count,
    findOwnedByIdOrThrow,
    findQueueSlot,
    listQueue,
    maxQueuePosition,
    service,
    setPosition,
    shiftDownFrom,
    tx,
  };
}

function ownedBook(queuePosition: Nullable<number>): BookWithRelations {
  return fakeOf<BookWithRelations>({ queuePosition });
}

function queueSlot(
  queuePosition: Nullable<number>,
  readingStatus: ReadingStatus,
): { queuePosition: Nullable<number>; readingStatus: ReadingStatus } {
  return { queuePosition, readingStatus };
}

describe("ReadingQueueService.addToQueue", () => {
  it("rejects with NotFoundError when the book is not owned by the user", async () => {
    const { findOwnedByIdOrThrow, service } = buildAddToQueueService();
    findOwnedByIdOrThrow.mockRejectedValue(new NotFoundError("Book not found"));

    await expect(
      service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" }),
    ).rejects.toThrow(NotFoundError);
  });

  it("rejects with ConflictError when the book is already in the queue", async () => {
    const { findOwnedByIdOrThrow, findQueueSlot, service } = buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(3));
    findQueueSlot.mockResolvedValue(queueSlot(3, "want_to_read"));

    await expect(
      service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" }),
    ).rejects.toThrow(ConflictError);
  });

  it("does not shift or set positions when the book is already in the queue", async () => {
    const { findOwnedByIdOrThrow, findQueueSlot, service, setPosition, shiftDownFrom } =
      buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(3));
    findQueueSlot.mockResolvedValue(queueSlot(3, "want_to_read"));

    await expect(
      service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" }),
    ).rejects.toThrow(ConflictError);
    expect(shiftDownFrom).not.toHaveBeenCalled();
    expect(setPosition).not.toHaveBeenCalled();
  });

  it("appends at maxPosition + 1 for end placement over an existing queue", async () => {
    const { findOwnedByIdOrThrow, maxQueuePosition, service, setPosition, shiftDownFrom, tx } =
      buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    maxQueuePosition.mockResolvedValue(3);

    await service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" });

    expect(shiftDownFrom).toHaveBeenCalledWith(USER_ID, 4, tx);
    expect(setPosition).toHaveBeenCalledWith(USER_ID, BOOK_ID, 4, tx);
  });

  it("inserts at position 1 for start placement over an existing queue", async () => {
    const { count, findOwnedByIdOrThrow, service, setPosition, shiftDownFrom, tx } =
      buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    count.mockResolvedValue(3);

    await service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "start" });

    expect(shiftDownFrom).toHaveBeenCalledWith(USER_ID, 1, tx);
    expect(setPosition).toHaveBeenCalledWith(USER_ID, BOOK_ID, 1, tx);
  });

  it("inserts at the requested position for a valid specific placement", async () => {
    const { count, findOwnedByIdOrThrow, service, setPosition, shiftDownFrom, tx } =
      buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    count.mockResolvedValue(3);

    await service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "specific", position: 2 });

    expect(shiftDownFrom).toHaveBeenCalledWith(USER_ID, 2, tx);
    expect(setPosition).toHaveBeenCalledWith(USER_ID, BOOK_ID, 2, tx);
  });

  it("rejects with ValidationError when a specific position exceeds count + 1", async () => {
    const { count, findOwnedByIdOrThrow, service } = buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    count.mockResolvedValue(3);

    await expect(
      service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "specific", position: 99 }),
    ).rejects.toThrow(ValidationError);
  });

  it("does not shift or set positions when a specific position is out of range", async () => {
    const { count, findOwnedByIdOrThrow, service, setPosition, shiftDownFrom } =
      buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    count.mockResolvedValue(3);

    await expect(
      service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "specific", position: 99 }),
    ).rejects.toThrow(ValidationError);
    expect(shiftDownFrom).not.toHaveBeenCalled();
    expect(setPosition).not.toHaveBeenCalled();
  });

  it("returns the reloaded queue view after inserting the book", async () => {
    const { count, findOwnedByIdOrThrow, listQueue, service } = buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    count.mockResolvedValue(2);
    listQueue.mockResolvedValue([
      { id: "book-a", pagesCount: 120, queuePosition: 1 },
      { id: "book-b", pagesCount: 30, queuePosition: 2 },
    ]);

    const result = await service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" });

    expect(result).toEqual({
      count: 2,
      items: [
        { book: { id: "book-a", pagesCount: 120 }, position: 1 },
        { book: { id: "book-b", pagesCount: 30 }, position: 2 },
      ],
      totalCount: 2,
      totalPagesCount: 150,
    });
  });

  it("rejects with NotFoundError when the book disappears before the queue slot is read", async () => {
    const { findOwnedByIdOrThrow, findQueueSlot, service, setPosition } = buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    findQueueSlot.mockResolvedValue(null);

    await expect(
      service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" }),
    ).rejects.toThrow(NotFoundError);
    expect(setPosition).not.toHaveBeenCalled();
  });

  it("tags the already-queued conflict with READING_QUEUE_ALREADY_QUEUED", async () => {
    const { findOwnedByIdOrThrow, findQueueSlot, service } = buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    findQueueSlot.mockResolvedValue(queueSlot(3, "want_to_read"));

    await expect(
      service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" }),
    ).rejects.toMatchObject({ code: "READING_QUEUE_ALREADY_QUEUED", status: 409 });
  });

  it("reads the queue slot only after taking the user queue lock", async () => {
    const { acquireUserQueueLock, findOwnedByIdOrThrow, findQueueSlot, service, tx } =
      buildAddToQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));

    await service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" });

    expect(findQueueSlot).toHaveBeenCalledWith({ bookId: BOOK_ID, userId: USER_ID }, tx);
    const [lockOrder] = acquireUserQueueLock.mock.invocationCallOrder;
    const [slotOrder] = findQueueSlot.mock.invocationCallOrder;
    expect(lockOrder ?? Infinity).toBeLessThan(slotOrder ?? 0);
  });

  it.each(["finished", "dnf"] as const)(
    "rejects a %s book with 409 READING_QUEUE_CLOSED_STATUS and writes nothing",
    async (readingStatus) => {
      const { findOwnedByIdOrThrow, findQueueSlot, service, setPosition, shiftDownFrom } =
        buildAddToQueueService();
      findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
      findQueueSlot.mockResolvedValue(queueSlot(null, readingStatus));

      const added = service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" });

      await expect(added).rejects.toBeInstanceOf(ConflictError);
      await expect(added).rejects.toMatchObject({
        code: "READING_QUEUE_CLOSED_STATUS",
        status: 409,
      });
      expect(shiftDownFrom).not.toHaveBeenCalled();
      expect(setPosition).not.toHaveBeenCalled();
    },
  );

  it.each(["not_started", "want_to_read", "reading", "rereading", "paused"] as const)(
    "queues a %s book",
    async (readingStatus) => {
      const { findOwnedByIdOrThrow, findQueueSlot, maxQueuePosition, service, setPosition, tx } =
        buildAddToQueueService();
      findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
      findQueueSlot.mockResolvedValue(queueSlot(null, readingStatus));
      maxQueuePosition.mockResolvedValue(2);

      await service.addToQueue(USER_ID, { bookId: BOOK_ID, placement: "end" });

      expect(setPosition).toHaveBeenCalledWith(USER_ID, BOOK_ID, 3, tx);
    },
  );
});

function buildRemoveFromQueueService(): {
  acquireUserQueueLock: ReturnType<typeof vi.fn>;
  clearPosition: ReturnType<typeof vi.fn>;
  count: ReturnType<typeof vi.fn>;
  findOwnedByIdOrThrow: ReturnType<typeof vi.fn>;
  findQueuePosition: ReturnType<typeof vi.fn>;
  listQueue: ReturnType<typeof vi.fn>;
  service: ReadingQueueService;
  shiftUpAfter: ReturnType<typeof vi.fn>;
  tx: Prisma.TransactionClient;
} {
  const tx = fakeOf<Prisma.TransactionClient>();
  const findOwnedByIdOrThrow = vi.fn();
  const acquireUserQueueLock = vi.fn().mockResolvedValue(undefined);
  const findQueuePosition = vi.fn().mockResolvedValue(null);
  const clearPosition = vi.fn().mockResolvedValue(7);
  const shiftUpAfter = vi.fn().mockResolvedValue(undefined);
  const count = vi.fn().mockResolvedValue(0);
  const listQueue = vi.fn().mockResolvedValue([]);
  const viewOf = vi.fn((book: QueueRow): BookView =>
    fakeOf<BookView>({ id: book.id, pagesCount: book.pagesCount }),
  );
  const run = <T>(fn: (client: Prisma.TransactionClient) => Promise<T>): Promise<T> => fn(tx);

  const bookAccess = fakeOf<BookAccessService>({ findOwnedByIdOrThrow });
  const assembler = fakeOf<BookViewAssembler>({ forUser: vi.fn().mockResolvedValue(viewOf) });
  const repository = fakeOf<ReadingQueueRepository>({
    acquireUserQueueLock,
    clearPosition,
    count,
    findQueuePosition,
    listQueue,
    shiftUpAfter,
  });
  const transactionRunner = fakeOf<TransactionRunner>({ run });

  const service = new ReadingQueueService(
    bookAccess,
    fakeOf<BookReadingService>(),
    assembler,
    repository,
    transactionRunner,
    fakeOf<UserSettingsContextService>({ calendarDay: vi.fn() }),
  );
  return {
    acquireUserQueueLock,
    clearPosition,
    count,
    findOwnedByIdOrThrow,
    findQueuePosition,
    listQueue,
    service,
    shiftUpAfter,
    tx,
  };
}

describe("ReadingQueueService.removeFromQueue", () => {
  it("rejects with NotFoundError when the book is not owned by the user", async () => {
    const { findOwnedByIdOrThrow, service } = buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockRejectedValue(new NotFoundError("Book not found"));

    await expect(service.removeFromQueue(USER_ID, BOOK_ID)).rejects.toThrow(NotFoundError);
  });

  it("does not clear or shift positions when the book is not owned", async () => {
    const { clearPosition, findOwnedByIdOrThrow, service, shiftUpAfter } =
      buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockRejectedValue(new NotFoundError("Book not found"));

    await expect(service.removeFromQueue(USER_ID, BOOK_ID)).rejects.toThrow(NotFoundError);
    expect(clearPosition).not.toHaveBeenCalled();
    expect(shiftUpAfter).not.toHaveBeenCalled();
  });

  it("rejects with the not-in-queue message when the owned book has no queue position", async () => {
    const { findOwnedByIdOrThrow, service } = buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));

    await expect(service.removeFromQueue(USER_ID, BOOK_ID)).rejects.toThrow(
      "Книга не в черзі читання",
    );
  });

  it("does not clear or shift positions when the owned book has no queue position", async () => {
    const { clearPosition, findOwnedByIdOrThrow, service, shiftUpAfter } =
      buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));

    await expect(service.removeFromQueue(USER_ID, BOOK_ID)).rejects.toThrow(NotFoundError);
    expect(clearPosition).not.toHaveBeenCalled();
    expect(shiftUpAfter).not.toHaveBeenCalled();
  });

  it("clears the removed book position within the threaded transaction", async () => {
    const { clearPosition, findOwnedByIdOrThrow, findQueuePosition, service, tx } =
      buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
    findQueuePosition.mockResolvedValue(2);

    await service.removeFromQueue(USER_ID, BOOK_ID);

    expect(clearPosition).toHaveBeenCalledWith(USER_ID, BOOK_ID, tx);
  });

  it("shifts up the books positioned after the removed one within the threaded transaction", async () => {
    const { findOwnedByIdOrThrow, findQueuePosition, service, shiftUpAfter, tx } =
      buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
    findQueuePosition.mockResolvedValue(2);

    await service.removeFromQueue(USER_ID, BOOK_ID);

    expect(shiftUpAfter).toHaveBeenCalledWith(USER_ID, 2, tx);
  });

  it("returns the reloaded queue view after removing the book", async () => {
    const { count, findOwnedByIdOrThrow, findQueuePosition, listQueue, service } =
      buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
    findQueuePosition.mockResolvedValue(2);
    count.mockResolvedValue(2);
    listQueue.mockResolvedValue([
      { id: "book-a", pagesCount: 100, queuePosition: 1 },
      { id: "book-c", pagesCount: 50, queuePosition: 2 },
    ]);

    const result = await service.removeFromQueue(USER_ID, BOOK_ID);

    expect(result).toEqual({
      count: 2,
      items: [
        { book: { id: "book-a", pagesCount: 100 }, position: 1 },
        { book: { id: "book-c", pagesCount: 50 }, position: 2 },
      ],
      removed: { bookId: BOOK_ID, guardVersion: 7, previousPosition: 2 },
      totalCount: 2,
      totalPagesCount: 150,
    });
  });

  it("rejects with NotFoundError and does not shift when the book vanished before its position was cleared", async () => {
    const { clearPosition, findOwnedByIdOrThrow, findQueuePosition, service, shiftUpAfter } =
      buildRemoveFromQueueService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
    findQueuePosition.mockResolvedValue(2);
    clearPosition.mockResolvedValue(null);

    await expect(service.removeFromQueue(USER_ID, BOOK_ID)).rejects.toThrow(NotFoundError);
    expect(shiftUpAfter).not.toHaveBeenCalled();
  });
});

function buildReorderService(): {
  acquireUserQueueLock: ReturnType<typeof vi.fn>;
  count: ReturnType<typeof vi.fn>;
  findQueuedBookIds: ReturnType<typeof vi.fn>;
  listQueue: ReturnType<typeof vi.fn>;
  service: ReadingQueueService;
  setPosition: ReturnType<typeof vi.fn>;
  tx: Prisma.TransactionClient;
} {
  const tx = fakeOf<Prisma.TransactionClient>();
  const acquireUserQueueLock = vi.fn().mockResolvedValue(undefined);
  const findQueuedBookIds = vi.fn().mockResolvedValue([]);
  const setPosition = vi.fn().mockResolvedValue(undefined);
  const count = vi.fn().mockResolvedValue(0);
  const listQueue = vi.fn().mockResolvedValue([]);
  const viewOf = vi.fn((book: QueueRow): BookView =>
    fakeOf<BookView>({ id: book.id, pagesCount: book.pagesCount }),
  );
  const run = <T>(fn: (client: Prisma.TransactionClient) => Promise<T>): Promise<T> => fn(tx);

  const bookAccess = fakeOf<BookAccessService>();
  const assembler = fakeOf<BookViewAssembler>({ forUser: vi.fn().mockResolvedValue(viewOf) });
  const repository = fakeOf<ReadingQueueRepository>({
    acquireUserQueueLock,
    count,
    findQueuedBookIds,
    listQueue,
    setPosition,
  });
  const transactionRunner = fakeOf<TransactionRunner>({ run });

  const service = new ReadingQueueService(
    bookAccess,
    fakeOf<BookReadingService>(),
    assembler,
    repository,
    transactionRunner,
    fakeOf<UserSettingsContextService>({ calendarDay: vi.fn() }),
  );
  return { acquireUserQueueLock, count, findQueuedBookIds, listQueue, service, setPosition, tx };
}

function buildStartReadingService(): {
  acquireReadingLock: ReturnType<typeof vi.fn>;
  acquireUserQueueLock: ReturnType<typeof vi.fn>;
  clearPosition: ReturnType<typeof vi.fn>;
  count: ReturnType<typeof vi.fn>;
  findOwnedByIdOrThrow: ReturnType<typeof vi.fn>;
  findQueueSlot: ReturnType<typeof vi.fn>;
  listQueue: ReturnType<typeof vi.fn>;
  service: ReadingQueueService;
  shiftUpAfter: ReturnType<typeof vi.fn>;
  startReading: ReturnType<typeof vi.fn>;
  tx: Prisma.TransactionClient;
} {
  const tx = fakeOf<Prisma.TransactionClient>();
  const findOwnedByIdOrThrow = vi.fn();
  const acquireUserQueueLock = vi.fn().mockResolvedValue(undefined);
  const acquireReadingLock = vi.fn().mockResolvedValue(undefined);
  const findQueueSlot = vi.fn().mockResolvedValue(queueSlot(2, "want_to_read"));
  const startReading = vi.fn().mockResolvedValue(undefined);
  const clearPosition = vi.fn().mockResolvedValue(undefined);
  const shiftUpAfter = vi.fn().mockResolvedValue(undefined);
  const count = vi.fn().mockResolvedValue(0);
  const listQueue = vi.fn().mockResolvedValue([]);
  const viewOf = vi.fn((book: QueueRow): BookView =>
    fakeOf<BookView>({ id: book.id, pagesCount: book.pagesCount }),
  );
  const run = <T>(fn: (client: Prisma.TransactionClient) => Promise<T>): Promise<T> => fn(tx);

  const bookAccess = fakeOf<BookAccessService>({ acquireReadingLock, findOwnedByIdOrThrow });
  const bookReadingService = fakeOf<BookReadingService>({ startReading });
  const assembler = fakeOf<BookViewAssembler>({ forUser: vi.fn().mockResolvedValue(viewOf) });
  const repository = fakeOf<ReadingQueueRepository>({
    acquireUserQueueLock,
    clearPosition,
    count,
    findQueueSlot,
    listQueue,
    shiftUpAfter,
  });
  const transactionRunner = fakeOf<TransactionRunner>({ run });

  const service = new ReadingQueueService(
    bookAccess,
    bookReadingService,
    assembler,
    repository,
    transactionRunner,
    fakeOf<UserSettingsContextService>({ calendarDay: vi.fn() }),
  );
  return {
    acquireReadingLock,
    acquireUserQueueLock,
    clearPosition,
    count,
    findOwnedByIdOrThrow,
    findQueueSlot,
    listQueue,
    service,
    shiftUpAfter,
    startReading,
    tx,
  };
}

describe("ReadingQueueService.reorder", () => {
  it("rejects with ValidationError when the order contains duplicate ids", async () => {
    const { service } = buildReorderService();

    await expect(
      service.reorder(USER_ID, { order: ["book-a", "book-a", "book-b"] }),
    ).rejects.toThrow(ValidationError);
  });

  it("does not set any position when the order contains duplicate ids", async () => {
    const { service, setPosition } = buildReorderService();

    await expect(
      service.reorder(USER_ID, { order: ["book-a", "book-a", "book-b"] }),
    ).rejects.toThrow(ValidationError);
    expect(setPosition).not.toHaveBeenCalled();
  });

  it("rejects with ValidationError when the order omits a queued id", async () => {
    const { findQueuedBookIds, service } = buildReorderService();
    findQueuedBookIds.mockResolvedValue(["book-a", "book-b", "book-c"]);

    await expect(service.reorder(USER_ID, { order: ["book-a", "book-b"] })).rejects.toThrow(
      ValidationError,
    );
  });

  it("does not set any position when the order omits a queued id", async () => {
    const { findQueuedBookIds, service, setPosition } = buildReorderService();
    findQueuedBookIds.mockResolvedValue(["book-a", "book-b", "book-c"]);

    await expect(service.reorder(USER_ID, { order: ["book-a", "book-b"] })).rejects.toThrow(
      ValidationError,
    );
    expect(setPosition).not.toHaveBeenCalled();
  });

  it("rejects with ValidationError when the order includes a foreign id of matching length", async () => {
    const { findQueuedBookIds, service } = buildReorderService();
    findQueuedBookIds.mockResolvedValue(["book-a", "book-b", "book-c"]);

    await expect(
      service.reorder(USER_ID, { order: ["book-a", "book-b", "book-x"] }),
    ).rejects.toThrow(ValidationError);
  });

  it("does not set any position when the order includes a foreign id", async () => {
    const { findQueuedBookIds, service, setPosition } = buildReorderService();
    findQueuedBookIds.mockResolvedValue(["book-a", "book-b", "book-c"]);

    await expect(
      service.reorder(USER_ID, { order: ["book-a", "book-b", "book-x"] }),
    ).rejects.toThrow(ValidationError);
    expect(setPosition).not.toHaveBeenCalled();
  });

  it("sets each queued book position by its index within the threaded transaction", async () => {
    const { findQueuedBookIds, service, setPosition, tx } = buildReorderService();
    findQueuedBookIds.mockResolvedValue(["book-a", "book-b", "book-c"]);

    await service.reorder(USER_ID, { order: ["book-c", "book-a", "book-b"] });

    expect(setPosition).toHaveBeenNthCalledWith(1, USER_ID, "book-c", 1, tx);
    expect(setPosition).toHaveBeenNthCalledWith(2, USER_ID, "book-a", 2, tx);
    expect(setPosition).toHaveBeenNthCalledWith(3, USER_ID, "book-b", 3, tx);
  });

  it("returns the reloaded queue view after reordering", async () => {
    const { count, findQueuedBookIds, listQueue, service } = buildReorderService();
    findQueuedBookIds.mockResolvedValue(["book-a", "book-b", "book-c"]);
    count.mockResolvedValue(3);
    listQueue.mockResolvedValue([
      { id: "book-c", pagesCount: 30, queuePosition: 1 },
      { id: "book-a", pagesCount: 100, queuePosition: 2 },
      { id: "book-b", pagesCount: 250, queuePosition: 3 },
    ]);

    const result = await service.reorder(USER_ID, { order: ["book-c", "book-a", "book-b"] });

    expect(result).toEqual({
      count: 3,
      items: [
        { book: { id: "book-c", pagesCount: 30 }, position: 1 },
        { book: { id: "book-a", pagesCount: 100 }, position: 2 },
        { book: { id: "book-b", pagesCount: 250 }, position: 3 },
      ],
      totalCount: 3,
      totalPagesCount: 380,
    });
  });
});

describe("ReadingQueueService.startReading", () => {
  it("rejects with NotFoundError when the book is not owned by the user", async () => {
    const { findOwnedByIdOrThrow, service } = buildStartReadingService();
    findOwnedByIdOrThrow.mockRejectedValue(new NotFoundError("Book not found"));

    await expect(service.startReading(USER_ID, BOOK_ID, true)).rejects.toThrow(NotFoundError);
  });

  it("does not start reading or dequeue the book when it is not owned", async () => {
    const { clearPosition, findOwnedByIdOrThrow, service, shiftUpAfter, startReading } =
      buildStartReadingService();
    findOwnedByIdOrThrow.mockRejectedValue(new NotFoundError("Book not found"));

    await expect(service.startReading(USER_ID, BOOK_ID, true)).rejects.toThrow(NotFoundError);
    expect(startReading).not.toHaveBeenCalled();
    expect(clearPosition).not.toHaveBeenCalled();
    expect(shiftUpAfter).not.toHaveBeenCalled();
  });

  it("marks the book as reading within the threaded transaction when it is queued and removeFromQueue is true", async () => {
    const { findOwnedByIdOrThrow, service, startReading, tx } = buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));

    await service.startReading(USER_ID, BOOK_ID, true);

    expect(startReading).toHaveBeenCalledWith(USER_ID, BOOK_ID, tx);
  });

  it("clears the started book position within the threaded transaction when it is queued and removeFromQueue is true", async () => {
    const { clearPosition, findOwnedByIdOrThrow, findQueueSlot, service, tx } =
      buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
    findQueueSlot.mockResolvedValue(queueSlot(2, "want_to_read"));

    await service.startReading(USER_ID, BOOK_ID, true);

    expect(clearPosition).toHaveBeenCalledWith(USER_ID, BOOK_ID, tx);
  });

  it("shifts up the books positioned after the started one within the threaded transaction", async () => {
    const { findOwnedByIdOrThrow, findQueueSlot, service, shiftUpAfter, tx } =
      buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
    findQueueSlot.mockResolvedValue(queueSlot(2, "want_to_read"));

    await service.startReading(USER_ID, BOOK_ID, true);

    expect(shiftUpAfter).toHaveBeenCalledWith(USER_ID, 2, tx);
  });

  it("marks the book as reading when removeFromQueue is false and the book is queued", async () => {
    const { findOwnedByIdOrThrow, service, startReading, tx } = buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));

    await service.startReading(USER_ID, BOOK_ID, false);

    expect(startReading).toHaveBeenCalledWith(USER_ID, BOOK_ID, tx);
  });

  it("does not dequeue the book when removeFromQueue is false", async () => {
    const { clearPosition, findOwnedByIdOrThrow, service, shiftUpAfter } =
      buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));

    await service.startReading(USER_ID, BOOK_ID, false);

    expect(clearPosition).not.toHaveBeenCalled();
    expect(shiftUpAfter).not.toHaveBeenCalled();
  });

  it("rejects with 409 READING_QUEUE_STALE_START when removeFromQueue is true but the book is not queued", async () => {
    const { findOwnedByIdOrThrow, findQueueSlot, service, startReading } =
      buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    findQueueSlot.mockResolvedValue(queueSlot(null, "want_to_read"));

    const started = service.startReading(USER_ID, BOOK_ID, true);

    await expect(started).rejects.toBeInstanceOf(ConflictError);
    await expect(started).rejects.toMatchObject({
      code: "READING_QUEUE_STALE_START",
      status: 409,
    });
    expect(startReading).not.toHaveBeenCalled();
  });

  it("does not dequeue when removeFromQueue is true but the book has no queue position", async () => {
    const { clearPosition, findOwnedByIdOrThrow, findQueueSlot, service, shiftUpAfter } =
      buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(null));
    findQueueSlot.mockResolvedValue(queueSlot(null, "want_to_read"));

    await expect(service.startReading(USER_ID, BOOK_ID, true)).rejects.toThrow(ConflictError);
    expect(clearPosition).not.toHaveBeenCalled();
    expect(shiftUpAfter).not.toHaveBeenCalled();
  });

  it("returns the reloaded queue view after starting reading", async () => {
    const { count, findOwnedByIdOrThrow, listQueue, service } = buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(1));
    count.mockResolvedValue(2);
    listQueue.mockResolvedValue([
      { id: "book-a", pagesCount: 100, queuePosition: 1 },
      { id: "book-b", pagesCount: 250, queuePosition: 2 },
    ]);

    const result = await service.startReading(USER_ID, BOOK_ID, false);

    expect(result).toEqual({
      count: 2,
      items: [
        { book: { id: "book-a", pagesCount: 100 }, position: 1 },
        { book: { id: "book-b", pagesCount: 250 }, position: 2 },
      ],
      totalCount: 2,
      totalPagesCount: 350,
    });
  });

  it("takes the queue lock, then the book reading lock, before reading the queue slot", async () => {
    const {
      acquireReadingLock,
      acquireUserQueueLock,
      findOwnedByIdOrThrow,
      findQueueSlot,
      service,
      tx,
    } = buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));

    await service.startReading(USER_ID, BOOK_ID, false);

    expect(acquireUserQueueLock).toHaveBeenCalledWith(USER_ID, tx);
    expect(acquireReadingLock).toHaveBeenCalledWith({ bookId: BOOK_ID, client: tx });
    const [queueLockOrder] = acquireUserQueueLock.mock.invocationCallOrder;
    const [readingLockOrder] = acquireReadingLock.mock.invocationCallOrder;
    const [slotOrder] = findQueueSlot.mock.invocationCallOrder;
    expect(queueLockOrder ?? Infinity).toBeLessThan(readingLockOrder ?? 0);
    expect(readingLockOrder ?? Infinity).toBeLessThan(slotOrder ?? 0);
  });

  it("rejects with NotFoundError when the book disappears before the queue slot is read", async () => {
    const { findOwnedByIdOrThrow, findQueueSlot, service, startReading } =
      buildStartReadingService();
    findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
    findQueueSlot.mockResolvedValue(null);

    await expect(service.startReading(USER_ID, BOOK_ID, true)).rejects.toThrow(NotFoundError);
    expect(startReading).not.toHaveBeenCalled();
  });

  it.each(["not_started", "want_to_read"] as const)(
    "starts a queued %s book",
    async (readingStatus) => {
      const { findOwnedByIdOrThrow, findQueueSlot, service, startReading, tx } =
        buildStartReadingService();
      findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
      findQueueSlot.mockResolvedValue(queueSlot(2, readingStatus));

      await service.startReading(USER_ID, BOOK_ID, false);

      expect(startReading).toHaveBeenCalledWith(USER_ID, BOOK_ID, tx);
    },
  );

  it.each(["reading", "rereading", "paused", "finished", "dnf"] as const)(
    "rejects a queued %s book with 409 READING_QUEUE_STALE_START and leaves the queue untouched",
    async (readingStatus) => {
      const {
        clearPosition,
        findOwnedByIdOrThrow,
        findQueueSlot,
        service,
        shiftUpAfter,
        startReading,
      } = buildStartReadingService();
      findOwnedByIdOrThrow.mockResolvedValue(ownedBook(2));
      findQueueSlot.mockResolvedValue(queueSlot(2, readingStatus));

      await expect(service.startReading(USER_ID, BOOK_ID, true)).rejects.toMatchObject({
        code: "READING_QUEUE_STALE_START",
        status: 409,
      });
      expect(startReading).not.toHaveBeenCalled();
      expect(clearPosition).not.toHaveBeenCalled();
      expect(shiftUpAfter).not.toHaveBeenCalled();
    },
  );
});

function buildVolumeSummaryService(): {
  loadPaceAggregate: ReturnType<typeof vi.fn>;
  service: ReadingQueueService;
} {
  const calendarDay = vi.fn().mockResolvedValue(new Date("2026-07-23T00:00:00.000Z"));
  const loadPaceAggregate = vi.fn().mockResolvedValue({
    activeDaysInPeriod: 0,
    firstEventDate: new Date("2026-07-14T00:00:00.000Z"),
    lastEventDate: new Date("2026-07-14T00:00:00.000Z"),
    pagesReadInPeriod: 0,
  });
  const repository = fakeOf<ReadingQueueRepository>({
    loadPaceAggregate,
    loadVolumeRows: vi.fn().mockResolvedValue([]),
  });
  const service = new ReadingQueueService(
    fakeOf<BookAccessService>(),
    fakeOf<BookReadingService>(),
    fakeOf<BookViewAssembler>(),
    repository,
    fakeOf<TransactionRunner>(),
    fakeOf<UserSettingsContextService>({ calendarDay }),
  );
  return { loadPaceAggregate, service };
}

describe("ReadingQueueService.volumeSummary", () => {
  it("loads the pace aggregate from the reader's calendar day minus 89 days", async () => {
    const { loadPaceAggregate, service } = buildVolumeSummaryService();

    await service.volumeSummary(USER_ID);

    expect(loadPaceAggregate).toHaveBeenCalledWith(USER_ID, new Date("2026-04-25T00:00:00.000Z"));
  });

  it("counts the source period up to the reader's calendar day", async () => {
    const { service } = buildVolumeSummaryService();

    const result = await service.volumeSummary(USER_ID);

    expect(result.pace.sourcePeriodDays).toBe(10);
  });
});
