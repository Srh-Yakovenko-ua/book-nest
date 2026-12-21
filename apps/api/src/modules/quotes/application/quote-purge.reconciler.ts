import { Injectable } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import type { PurgeReconciler } from "../../../core/purge-reconciler.js";

import { createLogger } from "../../../core/logger.js";
import { createPurgeReconciler } from "../../../core/purge-reconciler.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { QuotesRepository } from "../infrastructure/quotes.repository.js";
import { QuoteCreateIntentService } from "./quote-create-intent.service.js";
import { QuoteLifecycleService } from "./quote-lifecycle.service.js";

const log = createLogger("quotes.create-receipts-cleanup");

@Injectable()
export class QuotePurgeReconciler {
  private readonly reconciler: PurgeReconciler;

  constructor(
    quotesRepository: QuotesRepository,
    lifecycleService: QuoteLifecycleService,
    private readonly createIntentService: QuoteCreateIntentService,
  ) {
    this.reconciler = createPurgeReconciler({
      batchSize: TRASH_RETENTION.reconcileBatchSize,
      findCandidates: (args) => quotesRepository.findPurgeCandidates(args),
      purge: ({ id, userId }) => lifecycleService.purge({ quoteId: id, userId }),
      scope: "quotes",
    });
  }

  @Cron(CronExpression.EVERY_HOUR)
  async sweep(): Promise<void> {
    await this.reconciler.sweep();
    await this.deleteExpiredReceipts();
  }

  private async deleteExpiredReceipts(): Promise<void> {
    try {
      await this.createIntentService.deleteExpiredReceipts();
    } catch (error) {
      log.error({ err: error }, "expired quote create receipts were not removed");
    }
  }
}
