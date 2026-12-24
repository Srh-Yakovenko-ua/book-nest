import type {
  BookDeleteBlockedDetails,
  BookDeleteItemResult,
  BookDeletionResult,
  BookRestoreReceipt,
  BookView,
  BulkRestoreInput,
  BulkRestoreItemResult,
  BulkRestoreResult,
  Nullable,
  PaginatedTrashedBooks,
  TrashedBooksQuery,
} from "@app/shared";

import { BOOK_DELETE_ERROR_CODES, BOOK_SERIES_PART_NUMBER_TAKEN_CODE } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";

import { assertNever } from "../../../core/assert-never.js";
import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, type HttpError, NotFoundError } from "../../../core/exceptions/errors.js";
import { createLogger } from "../../../core/logger.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { isUniqueConstraintError } from "../../../core/prisma-errors.js";
import { parseRestoreGeneration, toRestoreMissError } from "../../../core/trash-restore.js";
import { MediaService } from "../../media/index.js";
import { ReadingGoalSyncService } from "../../reading-goals/index.js";
import { type BookPurgeJob, collectMediaIds } from "../domain/book-purge.js";
import { toRestoreFailure } from "../domain/bulk-restore-result.js";
import { toTrashedBookView } from "../domain/trashed-book.mapper.js";
import { BooksRepository } from "../infrastructure/books.repository.js";
import { BookDeletionService } from "./book-deletion.service.js";
import { BookPurgeScheduler } from "./book-purge.scheduler.js";
import { BookViewAssembler } from "./book-view-assembler.js";

type RestoreRowInput = {
  bookId: string;
  generation: Date | undefined;
  tx: Prisma.TransactionClient;
  userId: string;
};

const log = createLogger("books.lifecycle");

const BOOK_LIFECYCLE_MESSAGES = {
  bookNotFound: "Book not found",
  deleteBlocked:
    "This book has an active loan or delivery; finish it before moving the book to the trash",
  partNumberTaken:
    "That part number is taken by another book in the series; free it before restoring",
} as const;

@Injectable()
export class BookLifecycleService {
  constructor(
    private readonly booksRepository: BooksRepository,
    private readonly viewAssembler: BookViewAssembler,
    private readonly mediaService: MediaService,
    private readonly purgeScheduler: BookPurgeScheduler,
    private readonly transactionRunner: TransactionRunner,
    private readonly readingGoalSyncService: ReadingGoalSyncService,
    private readonly bookDeletionService: BookDeletionService,
  ) {}

  async listTrash({
    query,
    userId,
  }: {
    query: TrashedBooksQuery;
    userId: string;
  }): Promise<PaginatedTrashedBooks> {
    const { skip, take } = pageSlice(query);
    const [rows, totalCount] = await Promise.all([
      this.booksRepository.listTrashed({ skip, take, userId }),
      this.booksRepository.countTrashed({ userId }),
    ]);

    return buildPaginator({
      items: rows.map((book) =>
        toTrashedBookView({ book, cover: this.mediaService.buildViewOrNull(book.coverMedia) }),
      ),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async purge({ bookId, userId }: BookPurgeJob): Promise<void> {
    const book = await this.booksRepository.findForPurge({ bookId, userId });
    if (book === null || book.deletedAt === null) {
      return;
    }

    const mediaIds = collectMediaIds(book);
    const purged = await this.booksRepository.hardDeleteIfTrashed({
      bookId,
      now: new Date(),
      userId,
    });
    if (purged === 0) {
      return;
    }

    for (const mediaId of mediaIds) {
      try {
        await this.mediaService.deleteIfUnreferenced({ id: mediaId, userId });
      } catch (error) {
        log.warn({ err: error, mediaId }, "failed to clean up orphaned book media");
      }
    }
  }

  async restore({
    bookId,
    expectedDeletedAt,
    userId,
  }: {
    bookId: string;
    expectedDeletedAt?: string;
    userId: string;
  }): Promise<BookView> {
    const generation = parseRestoreGeneration(expectedDeletedAt);
    await this.transactionRunner.run((tx) =>
      this.restoreInTransaction({ bookId, generation, tx, userId }),
    );

    await this.purgeScheduler.cancel(bookId);
    return this.viewAssembler.loadView({ bookId, userId });
  }

  async restoreMany({
    input,
    userId,
  }: {
    input: BulkRestoreInput;
    userId: string;
  }): Promise<BulkRestoreResult> {
    const items: BulkRestoreItemResult[] = [];
    for (const receipt of input.receipts) {
      items.push(await this.restoreReceipt({ receipt, userId }));
    }
    return { affected: items.filter((item) => item.status === "restored").length, items };
  }

  async softDelete({
    bookId,
    userId,
  }: {
    bookId: string;
    userId: string;
  }): Promise<BookDeletionResult> {
    const { items } = await this.bookDeletionService.deleteBooks({ bookIds: [bookId], userId });
    const [item] = items;
    if (item === undefined) {
      throw new NotFoundError(BOOK_LIFECYCLE_MESSAGES.bookNotFound);
    }
    return toSingleDeletionResult(item);
  }

  private async restoreInTransaction({
    bookId,
    generation,
    tx,
    userId,
  }: RestoreRowInput): Promise<void> {
    await this.booksRepository.acquireUserQueueLock(userId, tx);
    const state = await this.booksRepository.lockDeletionState({ bookId, userId }, tx);
    const restored = await this.restoreRow({ bookId, generation, tx, userId });
    if (restored === 0) {
      throw toBookRestoreMissError({ generation, state });
    }
    await this.readingGoalSyncService.syncBooks({ bookIds: [bookId], client: tx, userId });
  }

  private async restoreReceipt({
    receipt: { bookId, expectedDeletedAt },
    userId,
  }: {
    receipt: BookRestoreReceipt;
    userId: string;
  }): Promise<BulkRestoreItemResult> {
    const generation = parseRestoreGeneration(expectedDeletedAt);
    let isCommitAttempted = false;
    try {
      await this.transactionRunner.run(async (tx) => {
        isCommitAttempted = false;
        await this.restoreInTransaction({ bookId, generation, tx, userId });
        isCommitAttempted = true;
      });
    } catch (error) {
      const failure = toRestoreFailure({ bookId, error, isCommitAttempted });
      if (failure.status === "failed" || failure.status === "unknown") {
        log.error({ bookId, err: error, outcome: failure.status }, "bulk book restore failed");
      }
      return failure;
    }

    await this.purgeScheduler.cancel(bookId);
    return { bookId, status: "restored" };
  }

  private async restoreRow({ bookId, generation, tx, userId }: RestoreRowInput): Promise<number> {
    try {
      return await this.booksRepository.restore(
        { bookId, expectedDeletedAt: generation, userId },
        tx,
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictError(BOOK_LIFECYCLE_MESSAGES.partNumberTaken, {
          code: BOOK_SERIES_PART_NUMBER_TAKEN_CODE,
        });
      }
      throw error;
    }
  }
}

function toBookRestoreMissError({
  generation,
  state,
}: {
  generation: Date | undefined;
  state: Nullable<{ deletedAt: Nullable<Date> }>;
}): HttpError {
  if (generation === undefined) {
    return new NotFoundError(BOOK_LIFECYCLE_MESSAGES.bookNotFound);
  }
  return toRestoreMissError({
    expectedDeletedAt: generation,
    state: state === null ? null : { deletedAt: state.deletedAt, isParentActive: true },
  });
}

function toSingleDeletionResult(item: BookDeleteItemResult): BookDeletionResult {
  switch (item.status) {
    case "already_trashed":
    case "unavailable":
      throw new NotFoundError(BOOK_LIFECYCLE_MESSAGES.bookNotFound);
    case "blocked": {
      const details: BookDeleteBlockedDetails = { reasons: item.reasons };
      throw new ConflictError(BOOK_LIFECYCLE_MESSAGES.deleteBlocked, {
        code: BOOK_DELETE_ERROR_CODES.blocked,
        details,
      });
    }
    case "deleted":
      return { bookId: item.bookId, deletedAt: item.deletedAt, purgeAt: item.purgeAt };
    default:
      return assertNever(item);
  }
}
