import type {
  AddToReadingQueueInput,
  ReadingQueueItemView,
  ReadingQueueQuery,
  ReadingQueueRemovalView,
  ReadingQueueRemovedEntry,
  ReadingQueueSummaryView,
  ReadingQueueView,
  ReadingQueueVolumeSummaryView,
  ReorderReadingQueueInput,
} from "@app/shared";

import {
  isClosedReadingStatus,
  OwnershipStatusSchema,
  READING_QUEUE_ERROR_CODES,
  ReadingStatusSchema,
} from "@app/shared";
import { Injectable } from "@nestjs/common";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, NotFoundError, ValidationError } from "../../../core/exceptions/errors.js";
import { addDaysToUtcDay } from "../../../core/iso-date.js";
import { BookAccessService, BookReadingService, BookViewAssembler } from "../../books/index.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { computeQueueInsertPosition } from "../domain/queue-position.js";
import { isStartableFromQueue } from "../domain/queue-start-eligibility.js";
import {
  computeReadingQueueSummary,
  type ReadingQueueSummaryDomainRow,
} from "../domain/queue-summary.js";
import { computeQueueVolume, PACE_WINDOW_DAYS } from "../domain/queue-volume.js";
import { ReadingQueueRepository } from "../infrastructure/reading-queue.repository.js";

const ALREADY_IN_QUEUE_MESSAGE = "Книга вже є в черзі читання";
const NOT_IN_QUEUE_MESSAGE = "Книга не в черзі читання";
const INVALID_ORDER_MESSAGE = "Некоректний порядок черги";
const BOOK_NOT_FOUND_MESSAGE = "Book not found";
const CLOSED_BOOK_QUEUE_MESSAGE =
  "A finished or abandoned book cannot be added to the reading queue";
const STALE_QUEUE_START_MESSAGE =
  "Only an unread book that is still in the reading queue can be started from the queue";
const STALE_QUEUE_RETURN_MESSAGE =
  "The book's reading queue placement changed after it was removed, so it cannot be returned";

@Injectable()
export class ReadingQueueService {
  constructor(
    private readonly bookAccess: BookAccessService,
    private readonly bookReadingService: BookReadingService,
    private readonly bookViewAssembler: BookViewAssembler,
    private readonly readingQueueRepository: ReadingQueueRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly userSettingsContextService: UserSettingsContextService,
  ) {}

  async addToQueue(userId: string, input: AddToReadingQueueInput): Promise<ReadingQueueView> {
    await this.bookAccess.findOwnedByIdOrThrow({ bookId: input.bookId, userId });

    await this.transactionRunner.run(async (tx) => {
      await this.readingQueueRepository.acquireUserQueueLock(userId, tx);

      const slot = await this.readingQueueRepository.findQueueSlot(
        { bookId: input.bookId, userId },
        tx,
      );
      if (slot === null) {
        throw new NotFoundError(BOOK_NOT_FOUND_MESSAGE);
      }
      if (slot.queuePosition !== null) {
        throw new ConflictError(ALREADY_IN_QUEUE_MESSAGE, {
          code: READING_QUEUE_ERROR_CODES.ALREADY_QUEUED,
        });
      }
      if (isClosedReadingStatus(ReadingStatusSchema.parse(slot.readingStatus))) {
        throw new ConflictError(CLOSED_BOOK_QUEUE_MESSAGE, {
          code: READING_QUEUE_ERROR_CODES.CLOSED_STATUS,
        });
      }
      const isGuardedReturn = input.expectedGuardVersion !== undefined;
      if (isGuardedReturn && slot.queueGeneration !== input.expectedGuardVersion) {
        throw new ConflictError(STALE_QUEUE_RETURN_MESSAGE, {
          code: READING_QUEUE_ERROR_CODES.RETURN_STALE,
        });
      }

      const count = await this.readingQueueRepository.count(userId, tx);
      const maxPosition = await this.bookAccess.maxQueuePosition({ client: tx, userId });
      const result = computeQueueInsertPosition({
        count,
        maxPosition,
        placement: input.placement,
        position: isGuardedReturn
          ? clampToQueueLength({ count, position: input.position })
          : input.position,
      });
      if (!result.ok) {
        throw new ValidationError(result.message);
      }
      await this.readingQueueRepository.shiftDownFrom(userId, result.position, tx);
      await this.readingQueueRepository.setPosition(userId, input.bookId, result.position, tx);
    });

    return this.getQueue(userId);
  }

  async getQueue(userId: string, query?: ReadingQueueQuery): Promise<ReadingQueueView> {
    const [books, totalCount, toBookView] = await Promise.all([
      this.readingQueueRepository.listQueue(userId, query),
      this.readingQueueRepository.count(userId),
      this.bookViewAssembler.forUser(userId),
    ]);
    const items = books.flatMap<ReadingQueueItemView>((book) => {
      if (book.queuePosition === null) {
        return [];
      }
      return [{ book: toBookView(book), position: book.queuePosition }];
    });
    const totalPagesCount = items.reduce((total, item) => total + (item.book.pagesCount ?? 0), 0);

    return { count: items.length, items, totalCount, totalPagesCount };
  }

  async removeFromQueue(userId: string, bookId: string): Promise<ReadingQueueRemovalView> {
    await this.bookAccess.findOwnedByIdOrThrow({ bookId, userId });

    const removed = await this.transactionRunner.run(
      async (tx): Promise<ReadingQueueRemovedEntry> => {
        await this.readingQueueRepository.acquireUserQueueLock(userId, tx);

        const removedPosition = await this.readingQueueRepository.findQueuePosition(
          userId,
          bookId,
          tx,
        );
        if (removedPosition === null) {
          throw new NotFoundError(NOT_IN_QUEUE_MESSAGE);
        }
        const guardVersion = await this.readingQueueRepository.clearPosition(userId, bookId, tx);
        if (guardVersion === null) {
          throw new NotFoundError(NOT_IN_QUEUE_MESSAGE);
        }
        await this.readingQueueRepository.shiftUpAfter(userId, removedPosition, tx);
        return { bookId, guardVersion, previousPosition: removedPosition };
      },
    );

    const queue = await this.getQueue(userId);
    return { ...queue, removed };
  }

  async reorder(userId: string, input: ReorderReadingQueueInput): Promise<ReadingQueueView> {
    const order = input.order;
    if (new Set(order).size !== order.length) {
      throw new ValidationError(INVALID_ORDER_MESSAGE);
    }

    await this.transactionRunner.run(async (tx) => {
      await this.readingQueueRepository.acquireUserQueueLock(userId, tx);

      const current = await this.readingQueueRepository.findQueuedBookIds(userId, tx);
      const currentIds = new Set(current);
      if (order.length !== currentIds.size || !order.every((bookId) => currentIds.has(bookId))) {
        throw new ValidationError(INVALID_ORDER_MESSAGE);
      }

      for (const [index, bookId] of order.entries()) {
        await this.readingQueueRepository.setPosition(userId, bookId, index + 1, tx);
      }
    });

    return this.getQueue(userId);
  }

  async startReading(
    userId: string,
    bookId: string,
    removeFromQueue: boolean,
  ): Promise<ReadingQueueView> {
    await this.bookAccess.findOwnedByIdOrThrow({ bookId, userId });

    await this.transactionRunner.run(async (tx) => {
      await this.readingQueueRepository.acquireUserQueueLock(userId, tx);
      await this.bookAccess.acquireReadingLock({ bookId, client: tx });

      const slot = await this.readingQueueRepository.findQueueSlot({ bookId, userId }, tx);
      if (slot === null) {
        throw new NotFoundError(BOOK_NOT_FOUND_MESSAGE);
      }
      const queuePosition = slot.queuePosition;
      const readingStatus = ReadingStatusSchema.parse(slot.readingStatus);
      if (queuePosition === null || !isStartableFromQueue(readingStatus)) {
        throw new ConflictError(STALE_QUEUE_START_MESSAGE, {
          code: READING_QUEUE_ERROR_CODES.STALE_START,
        });
      }

      await this.bookReadingService.startReading(userId, bookId, tx);
      if (removeFromQueue) {
        await this.readingQueueRepository.clearPosition(userId, bookId, tx);
        await this.readingQueueRepository.shiftUpAfter(userId, queuePosition, tx);
      }
    });

    return this.getQueue(userId);
  }

  async summary(userId: string): Promise<ReadingQueueSummaryView> {
    const rows = await this.readingQueueRepository.loadSummaryRows(userId);
    const domainRows = rows.map<ReadingQueueSummaryDomainRow>((row) => ({
      ownershipStatus: OwnershipStatusSchema.parse(row.ownershipStatus),
      partNumber: row.partNumber,
      seriesBooks: (row.series?.books ?? []).map((seriesBook) => ({
        partNumber: seriesBook.partNumber,
        readingStatus: ReadingStatusSchema.parse(seriesBook.readingStatus),
      })),
      seriesId: row.seriesId,
    }));

    return computeReadingQueueSummary(domainRows);
  }

  async volumeSummary(userId: string): Promise<ReadingQueueVolumeSummaryView> {
    const now = new Date();
    const today = await this.userSettingsContextService.calendarDay({ now, userId });
    const paceWindowStart = addDaysToUtcDay({ day: today, days: -(PACE_WINDOW_DAYS - 1) });
    const [rows, paceRow] = await Promise.all([
      this.readingQueueRepository.loadVolumeRows(userId),
      this.readingQueueRepository.loadPaceAggregate(userId, paceWindowStart),
    ]);

    return computeQueueVolume({ paceRow, rows, today });
  }
}

function clampToQueueLength({
  count,
  position,
}: {
  count: number;
  position: number | undefined;
}): number | undefined {
  return position === undefined ? undefined : Math.min(position, count + 1);
}
