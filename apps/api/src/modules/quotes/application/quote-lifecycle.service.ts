import type { PaginatedTrashedQuotes, QuoteDeletionResult, TrashedQuotesQuery } from "@app/shared";

import { Injectable } from "@nestjs/common";

import { type HttpError, NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { parseRestoreGeneration, toRestoreMissError } from "../../../core/trash-restore.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { toTrashedQuoteView } from "../domain/trashed-quote.mapper.js";
import { QuotesRepository } from "../infrastructure/quotes.repository.js";
import { QuotePurgeScheduler } from "./quote-purge.scheduler.js";

const QUOTE_NOT_FOUND_MESSAGE = "Quote not found";

@Injectable()
export class QuoteLifecycleService {
  constructor(
    private readonly quotesRepository: QuotesRepository,
    private readonly purgeScheduler: QuotePurgeScheduler,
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
    const quote = await this.quotesRepository.findForPurge({ quoteId, userId });
    if (quote === null || quote.deletedAt === null) {
      return;
    }

    await this.quotesRepository.hardDeleteIfTrashed({
      now: new Date(),
      quoteId,
      userId,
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
