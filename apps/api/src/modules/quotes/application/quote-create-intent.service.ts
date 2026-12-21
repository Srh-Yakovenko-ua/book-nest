import type {
  Nullable,
  QuoteCreateExpiredDetails,
  QuoteCreateIntent,
  QuoteCreateIntentStatus,
} from "@app/shared";

import { QUOTE_CREATE_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";
import { isAfter } from "date-fns";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { QuoteWithBook, QuoteWriteData } from "../infrastructure/quotes.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError } from "../../../core/exceptions/errors.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { MediaService } from "../../media/index.js";
import { isQuoteCreateWindowOpen, toQuoteCreateWindow } from "../domain/quote-create-window.js";
import { toQuoteView } from "../domain/quote.mapper.js";
import { QuoteCreateReceiptsRepository } from "../infrastructure/quote-create-receipts.repository.js";
import { QuotesRepository } from "../infrastructure/quotes.repository.js";
import { digestQuoteCreateTarget, isSameQuoteCreateTarget } from "./quote-create-digest.js";

const INTENT_CONFLICT_MESSAGES = {
  expired: "The quote submission is too old or its time is wrong",
  mismatch: "This submission was already used for a different quote",
  unavailable: "The quote of this submission is no longer available",
} as const;

@Injectable()
export class QuoteCreateIntentService {
  constructor(
    private readonly mediaService: MediaService,
    private readonly quotesRepository: QuotesRepository,
    private readonly receiptsRepository: QuoteCreateReceiptsRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async createOnce({
    bookId,
    data,
    insert,
    intent,
    userId,
  }: {
    bookId: string;
    data: QuoteWriteData;
    insert: (client: Prisma.TransactionClient) => Promise<QuoteWithBook>;
    intent: QuoteCreateIntent;
    userId: string;
  }): Promise<QuoteWithBook> {
    const now = new Date();
    const window = toQuoteCreateWindow(intent.issuedAt);
    if (!isQuoteCreateWindowOpen({ now, window })) {
      throw new ConflictError(INTENT_CONFLICT_MESSAGES.expired, {
        code: QUOTE_CREATE_ERROR_CODES.intentExpired,
        details: { serverTime: now.toISOString() } satisfies QuoteCreateExpiredDetails,
      });
    }
    const targetDigest = digestQuoteCreateTarget({ bookId, data, issuedAt: window.issuedAt });

    return this.transactionRunner.run(async (tx) => {
      const isReserved = await this.receiptsRepository.reserve(
        {
          acceptedAt: now,
          expiresAt: window.expiresAt,
          intentId: intent.id,
          targetDigest,
          userId,
        },
        tx,
      );
      if (!isReserved) {
        return this.replay({ bookId, intentId: intent.id, targetDigest, userId }, tx);
      }

      const created = await insert(tx);
      await this.receiptsRepository.attachQuote(
        { intentId: intent.id, quoteId: created.id, userId },
        tx,
      );
      return created;
    });
  }

  async deleteExpiredReceipts(): Promise<void> {
    const now = new Date();
    const limit = TRASH_RETENTION.reconcileBatchSize;
    let deletedCount: number = limit;
    while (deletedCount === limit) {
      deletedCount = await this.receiptsRepository.deleteExpired({ limit, now });
    }
  }

  async status({
    bookId,
    intentId,
    userId,
  }: {
    bookId: string;
    intentId: string;
    userId: string;
  }): Promise<QuoteCreateIntentStatus> {
    const receipt = await this.receiptsRepository.find({ intentId, userId });
    if (receipt === null) {
      return { status: "unknown" };
    }
    if (isAfter(new Date(), receipt.expiresAt)) {
      return { status: "expired" };
    }
    const quote = await this.findReceiptQuote({ bookId, quoteId: receipt.quoteId, userId });
    if (quote === null) {
      return { status: "unavailable" };
    }
    return {
      quote: toQuoteView({
        cover: this.mediaService.buildViewOrNull(quote.book.coverMedia),
        quote,
      }),
      status: "committed",
    };
  }

  private async findReceiptQuote(
    {
      bookId,
      quoteId,
      userId,
    }: {
      bookId: string;
      quoteId: Nullable<string>;
      userId: string;
    },
    client?: Prisma.TransactionClient,
  ): Promise<Nullable<QuoteWithBook>> {
    if (quoteId === null) {
      return null;
    }
    return this.quotesRepository.findOwnedQuote({ bookId, quoteId, userId }, client);
  }

  private async replay(
    {
      bookId,
      intentId,
      targetDigest,
      userId,
    }: {
      bookId: string;
      intentId: string;
      targetDigest: string;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<QuoteWithBook> {
    const receipt = await this.receiptsRepository.find({ intentId, userId }, client);
    if (receipt === null || receipt.targetDigest === null) {
      throw unavailableIntentError();
    }
    if (!isSameQuoteCreateTarget({ accepted: receipt.targetDigest, received: targetDigest })) {
      throw new ConflictError(INTENT_CONFLICT_MESSAGES.mismatch, {
        code: QUOTE_CREATE_ERROR_CODES.intentMismatch,
      });
    }

    const quote = await this.findReceiptQuote({ bookId, quoteId: receipt.quoteId, userId }, client);
    if (quote === null) {
      throw unavailableIntentError();
    }
    return quote;
  }
}

function unavailableIntentError(): ConflictError {
  return new ConflictError(INTENT_CONFLICT_MESSAGES.unavailable, {
    code: QUOTE_CREATE_ERROR_CODES.intentUnavailable,
  });
}
