import type { PaginatedTrashedQuotes, QuoteDeletionResult, TrashedQuotesQuery } from "@app/shared";

import { Injectable } from "@nestjs/common";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { type HttpError, NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { parseRestoreGeneration, toRestoreMissError } from "../../../core/trash-restore.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { toTrashedQuoteView } from "../domain/trashed-quote.mapper.js";
import { QuoteCreateReceiptsRepository } from "../infrastructure/quote-create-receipts.repository.js";
import { QuotesRepository } from "../infrastructure/quotes.repository.js";
import { QuotePurgeScheduler } from "./quote-purge.scheduler.js";

const QUOTE_NOT_FOUND_MESSAGE = "Quote not found";

@Injectable()
export class QuoteLifecycleService {
  constructor(
    private readonly quotesRepository: QuotesRepository,
    private readonly purgeScheduler: QuotePurgeScheduler,
    private readonly receiptsRepository: QuoteCreateReceiptsRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async listTrash({
    query,
    userId,
  }: {
    query: TrashedQuotesQuery;
    userId: string;
  }): Promise<PaginatedTrashedQuotes> {
    const { skip, take } = pageSlice(query);
    const [rows, totalCount] = await Promise.all([
      this.quotesRepository.listTrashed({ skip, take, userId }),
      this.quotesRepository.countTrashed({ userId }),
    ]);

    return buildPaginator({
      items: rows.map(toTrashedQuoteView),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async purge({ quoteId, userId }: { quoteId: string; userId: string }): Promise<void> {
    const now = new Date();
    await this.transactionRunner.run(async (tx) => {
      const isOverdue = await this.quotesRepository.lockOverdue({ now, quoteId, userId }, tx);
      if (!isOverdue) {
        return;
      }

      await this.receiptsRepository.clearDigests({ quoteId, userId }, tx);
      await this.quotesRepository.hardDeleteIfTrashed({ now, quoteId, userId }, tx);
    });
  }

  async restore({
    bookId,
    expectedDeletedAt,
    quoteId,
    userId,
  }: {
    bookId: string;
    expectedDeletedAt?: string;
    quoteId: string;
    userId: string;
  }): Promise<void> {
    const generation = parseRestoreGeneration(expectedDeletedAt);
    const restored = await this.quotesRepository.restore({
      bookId,
      expectedDeletedAt: generation,
      quoteId,
      userId,
    });
    if (restored === 0) {
      throw await this.restoreMissError({ bookId, generation, quoteId, userId });
    }

    await this.purgeScheduler.cancel(quoteId);
  }

  async softDelete({
    quoteId,
    userId,
  }: {
    quoteId: string;
    userId: string;
  }): Promise<QuoteDeletionResult> {
    const stamp = TRASH_RETENTION.stamp();
    const affected = await this.quotesRepository.softDelete({ quoteId, stamp, userId });
    if (affected === 0) {
      throw new NotFoundError(QUOTE_NOT_FOUND_MESSAGE);
    }

    await this.purgeScheduler.schedule({ quoteId, userId });

    return {
      deletedAt: stamp.deletedAt.toISOString(),
      purgeAt: stamp.purgeAt.toISOString(),
      quoteId,
    };
  }

  private async restoreMissError({
    bookId,
    generation,
    quoteId,
    userId,
  }: {
    bookId: string;
    generation: Date | undefined;
    quoteId: string;
    userId: string;
  }): Promise<HttpError> {
    if (generation === undefined) {
      return new NotFoundError(QUOTE_NOT_FOUND_MESSAGE);
    }
    const row = await this.quotesRepository.findDeletionState({ bookId, quoteId, userId });
    return toRestoreMissError({
      expectedDeletedAt: generation,
      state:
        row === null
          ? null
          : { deletedAt: row.deletedAt, isParentActive: row.book.deletedAt === null },
    });
  }
}
