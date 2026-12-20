import { Injectable } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import type { ExclusiveTask } from "../../../core/exclusive-task.js";

import { createExclusiveTask } from "../../../core/exclusive-task.js";
import { createLogger } from "../../../core/logger.js";
import { LIST_RETURN_MARKER } from "../domain/list-return-marker.js";
import { ListMembershipRepository } from "../infrastructure/list-membership.repository.js";

const SWEEP_SCOPE = "books.list-return-marker-prune";

const log = createLogger(SWEEP_SCOPE);

@Injectable()
export class ListReturnMarkerReconciler {
  private readonly sweepExclusively: ExclusiveTask;

  constructor(private readonly membershipRepository: ListMembershipRepository) {
    this.sweepExclusively = createExclusiveTask({
      run: () => this.runSafely(),
      scope: SWEEP_SCOPE,
    });
  }

  async run({ now }: { now: Date }): Promise<number> {
    let deleted = 0;

    for (let batch = 0; batch < LIST_RETURN_MARKER.pruneMaxBatchesPerSweep; batch += 1) {
      const deletedInBatch = await this.membershipRepository.deleteExpiredReturnMarkersBatch({
        expiredBefore: now,
        limit: LIST_RETURN_MARKER.pruneBatchSize,
      });
      deleted += deletedInBatch;

      if (deletedInBatch < LIST_RETURN_MARKER.pruneBatchSize) {
        return deleted;
      }
    }

    log.warn(
      { deleted },
      "list return marker prune hit its per-sweep batch cap, expired markers remain for the next tick",
    );
    return deleted;
  }

  @Cron(CronExpression.EVERY_HOUR)
  sweep(): Promise<void> {
    return this.sweepExclusively();
  }

  private async runSafely(): Promise<void> {
    try {
      const deleted = await this.run({ now: new Date() });
      if (deleted > 0) {
        log.info({ deleted }, "deleted expired list return markers");
      }
    } catch (error) {
      log.error({ err: error }, "list return marker prune failed");
    }
  }
}
