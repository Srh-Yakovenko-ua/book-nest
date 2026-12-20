import type { BookDeleteItemResult, BookDeletePreview, BulkBookDeleteResult } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { BookDeletionSnapshot, TrashedBookStamp } from "../domain/book-deletion.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { ReadingGoalSyncService } from "../../reading-goals/index.js";
import {
  selectDeletableBookIds,
  toBookDeleteEligibility,
  toBookDeleteItemResult,
} from "../domain/book-deletion.js";
import { BooksRepository } from "../infrastructure/books.repository.js";
import { BulkBooksRepository } from "../infrastructure/bulk-books.repository.js";
import { BookPurgeScheduler } from "./book-purge.scheduler.js";

@Injectable()
export class BookDeletionService {
  constructor(
    private readonly bulkBooksRepository: BulkBooksRepository,
    private readonly booksRepository: BooksRepository,
    private readonly readingGoalSyncService: ReadingGoalSyncService,
    private readonly purgeScheduler: BookPurgeScheduler,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async deleteBooks({
    bookIds,
    userId,
  }: {
    bookIds: string[];
    userId: string;
  }): Promise<BulkBookDeleteResult> {
    const requestedIds = [...new Set(bookIds)];
    const stamp = TRASH_RETENTION.stamp();

    const { snapshots, trashed } = await this.transactionRunner.run(async (tx) => {
      await this.booksRepository.acquireUserQueueLock(userId, tx);
      const lockedSnapshots = await this.bulkBooksRepository.lockDeletionSnapshots(
        { bookIds: requestedIds, userId },
        tx,
      );
      const trashedBooks = await this.bulkBooksRepository.trashActiveBooks(
        { bookIds: selectDeletableBookIds(lockedSnapshots), stamp, userId },
        tx,
      );
      if (trashedBooks.length > 0) {
        await this.readingGoalSyncService.syncBooks({
          bookIds: trashedBooks.map((book) => book.id),
          client: tx,
          userId,
        });
      }
      return { snapshots: lockedSnapshots, trashed: trashedBooks };
    });

    if (trashed.length > 0) {
      await this.purgeScheduler.scheduleMany({ bookIds: trashed.map((book) => book.id), userId });
    }

    return {
      affected: trashed.length,
      items: toDeleteItems({ requestedIds, snapshots, trashed }),
    };
  }

  async preview({
    bookIds,
    userId,
  }: {
    bookIds: string[];
    userId: string;
  }): Promise<BookDeletePreview> {
    const requestedIds = [...new Set(bookIds)];
    const snapshots = await this.bulkBooksRepository.findDeletionSnapshots({
      bookIds: requestedIds,
      userId,
    });
    const snapshotById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));

    return {
      items: requestedIds.map((bookId) =>
        toBookDeleteEligibility({ bookId, snapshot: snapshotById.get(bookId) }),
      ),
    };
  }
}

function toDeleteItems({
  requestedIds,
  snapshots,
  trashed,
}: {
  requestedIds: string[];
  snapshots: BookDeletionSnapshot[];
  trashed: TrashedBookStamp[];
}): BookDeleteItemResult[] {
  const snapshotById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const trashedById = new Map(trashed.map((book) => [book.id, book]));

  return requestedIds.map((bookId) =>
    toBookDeleteItemResult({
      bookId,
      snapshot: snapshotById.get(bookId),
      trashed: trashedById.get(bookId),
    }),
  );
}
