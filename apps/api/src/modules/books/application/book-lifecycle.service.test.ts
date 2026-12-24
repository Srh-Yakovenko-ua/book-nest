import type { Queue } from "bullmq";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { MediaService } from "../../media/index.js";
import type { ReadingGoalSyncService } from "../../reading-goals/index.js";
import type { BookPurgeJob } from "../domain/book-purge.js";
import type { BooksRepository } from "../infrastructure/books.repository.js";
import type { BookDeletionService } from "./book-deletion.service.js";
import type { BookViewAssembler } from "./book-view-assembler.js";

import { Prisma } from "../../../generated/prisma/client.js";
import { fakeOf } from "../../../test/fake.js";
import { BookLifecycleService } from "./book-lifecycle.service.js";
import { BookPurgeScheduler } from "./book-purge.scheduler.js";

const TX = fakeOf<Prisma.TransactionClient>();

const USER_ID = "11111111-1111-4111-8111-111111111111";
const BOOK_A = "22222222-2222-4222-8222-222222222201";
const BOOK_B = "22222222-2222-4222-8222-222222222202";
const DELETED_AT = "2026-07-07T09:00:00.000Z";
const RECEIPTS = [
  { bookId: BOOK_A, expectedDeletedAt: DELETED_AT },
  { bookId: BOOK_B, expectedDeletedAt: DELETED_AT },
];

type RestoreWork = (client: Prisma.TransactionClient) => Promise<void>;

function buildService() {
  const restore = vi.fn<BooksRepository["restore"]>().mockResolvedValue(1);
  const syncBooks = vi.fn<ReadingGoalSyncService["syncBooks"]>().mockResolvedValue(undefined);
  const removeJob = vi.fn<(jobId: string) => Promise<number>>().mockResolvedValue(1);
  const run = vi.fn((work: RestoreWork): Promise<void> => work(TX));

  const service = new BookLifecycleService(
    fakeOf<BooksRepository>({
      acquireUserQueueLock: vi.fn().mockResolvedValue(undefined),
      lockDeletionState: vi.fn().mockResolvedValue({ deletedAt: new Date(DELETED_AT) }),
      restore,
    }),
    fakeOf<BookViewAssembler>(),
    fakeOf<MediaService>(),
    new BookPurgeScheduler(fakeOf<Queue<BookPurgeJob>>({ remove: removeJob })),
    { run } as unknown as TransactionRunner,
    fakeOf<ReadingGoalSyncService>({ syncBooks }),
    fakeOf<BookDeletionService>(),
  );
  return { removeJob, restore, run, service, syncBooks };
}

function writeConflict(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("write conflict", {
    clientVersion: "test",
    code: "P2034",
  });
}

describe("BookLifecycleService.restoreMany", () => {
  it("restores every book in its own transaction and cancels each purge job", async () => {
    const { removeJob, run, service } = buildService();

    const result = await service.restoreMany({ input: { receipts: RECEIPTS }, userId: USER_ID });

    expect(result).toEqual({
      affected: 2,
      items: [
        { bookId: BOOK_A, status: "restored" },
        { bookId: BOOK_B, status: "restored" },
      ],
    });
    expect(run).toHaveBeenCalledTimes(2);
    expect(removeJob.mock.calls).toEqual([[BOOK_A], [BOOK_B]]);
  });

  it("reports failed when the transaction body throws and moves on to the next book", async () => {
    const { removeJob, service, syncBooks } = buildService();
    syncBooks.mockRejectedValueOnce(new Error("goal sync broke"));

    const result = await service.restoreMany({ input: { receipts: RECEIPTS }, userId: USER_ID });

    expect(result).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK_A, status: "failed" },
        { bookId: BOOK_B, status: "restored" },
      ],
    });
    expect(removeJob.mock.calls).toEqual([[BOOK_B]]);
  });

  it("reports unknown when the connection drops around the commit", async () => {
    const { removeJob, run, service } = buildService();
    run.mockImplementationOnce(async (work) => {
      await work(TX);
      throw new Error("Connection terminated unexpectedly");
    });

    const result = await service.restoreMany({ input: { receipts: RECEIPTS }, userId: USER_ID });

    expect(result).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK_A, status: "unknown" },
        { bookId: BOOK_B, status: "restored" },
      ],
    });
    expect(removeJob.mock.calls).toEqual([[BOOK_B]]);
  });

  it("reports failed when the database refuses the commit with a write conflict", async () => {
    const { run, service } = buildService();
    run.mockImplementationOnce(async (work) => {
      await work(TX);
      throw writeConflict();
    });

    const { items } = await service.restoreMany({
      input: { receipts: RECEIPTS },
      userId: USER_ID,
    });

    expect(items.at(0)).toEqual({ bookId: BOOK_A, status: "failed" });
  });

  it("reports failed when a retried attempt breaks before its own commit", async () => {
    const { run, service, syncBooks } = buildService();
    syncBooks.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("goal sync broke"));
    run.mockImplementationOnce(async (work) => {
      await work(TX);
      return work(TX);
    });

    const { items } = await service.restoreMany({
      input: { receipts: RECEIPTS },
      userId: USER_ID,
    });

    expect(items.at(0)).toEqual({ bookId: BOOK_A, status: "failed" });
  });

  it("still reports restored when the purge job cannot be cancelled", async () => {
    const { removeJob, service } = buildService();
    removeJob.mockRejectedValue(new Error("redis is down"));

    const result = await service.restoreMany({ input: { receipts: RECEIPTS }, userId: USER_ID });

    expect(result.affected).toBe(2);
  });
});

describe("BookLifecycleService.restore", () => {
  it("rejects with the stale code when the generation does not match", async () => {
    const { restore, service } = buildService();
    restore.mockResolvedValue(0);

    await expect(
      service.restore({
        bookId: BOOK_A,
        expectedDeletedAt: "2026-07-06T09:00:00.000Z",
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: TRASH_RESTORE_ERROR_CODES.stale });
  });
});
