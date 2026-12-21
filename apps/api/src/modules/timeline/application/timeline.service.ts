import type {
  CreateTimelineInput,
  DeleteTimelineQuery,
  Nullable,
  ReorderTimelinesInput,
  SetDefaultTimelineInput,
  TimelineDeletionResult,
  TimelineImpactChangedDetails,
  TimelineListView,
  TimelineRevealQuery,
  TimelineSummaryView,
  TimelineView,
  UpdateTimelineInput,
} from "@app/shared";

import {
  pickAvailablePaletteColor,
  resolveTimelineReadingPosition,
  TIMELINE_ERROR_CODES,
} from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { TrashStamp } from "../../../core/trash-retention.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { UpdateTimelineFields } from "../infrastructure/timeline.repository.js";

import { assertNotStale } from "../../../core/assert-not-stale.js";
import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, NotFoundError, ValidationError } from "../../../core/exceptions/errors.js";
import { isUniqueConstraintError } from "../../../core/prisma-errors.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { BookAccessService } from "../../books/index.js";
import { toTimelineRevealScope } from "../domain/event-visibility.js";
import { appendPosition, computeSparsePosition } from "../domain/sparse-position.js";
import { emptyToNull } from "../domain/timeline-fields.js";
import { toTimelineView } from "../domain/timeline.mapper.js";
import { TimelineEventRepository } from "../infrastructure/timeline-event.repository.js";
import { TimelineRepository, type TimelineRow } from "../infrastructure/timeline.repository.js";
import {
  loadLineProjection,
  loadWriteLineProjection,
  requireBookContext,
  requireProjectedTimeline,
} from "./timeline-line-projection.loader.js";
import { TimelinePurgeScheduler } from "./timeline-purge.scheduler.js";

@Injectable()
export class TimelineService {
  constructor(
    private readonly bookAccess: BookAccessService,
    private readonly timelineRepository: TimelineRepository,
    private readonly timelineEventRepository: TimelineEventRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly purgeScheduler: TimelinePurgeScheduler,
  ) {}

  async createTimeline(
    userId: string,
    bookId: string,
    input: CreateTimelineInput,
  ): Promise<TimelineView> {
    await this.assertBookOwned(userId, bookId);

    const created = await this.transactionRunner.run(async (tx) => {
      await this.timelineRepository.acquireBookLock(bookId, tx);
      await this.timelineRepository.ensureDefault(bookId, tx);
      const usedColors = await this.timelineRepository.listActiveColorKeys(bookId, tx);
      const position = appendPosition(await this.timelineRepository.maxPosition(bookId, tx));
      try {
        return await this.timelineRepository.create(
          {
            bookId,
            colorKey: input.colorKey ?? pickAvailablePaletteColor(usedColors),
            description: emptyToNull(input.description),
            isDefault: false,
            name: input.name,
            position,
          },
          tx,
        );
      } catch (error) {
        throw this.mapUniqueNameError(error);
      }
    });

    const projection = await loadWriteLineProjection({
      bookId,
      repository: this.timelineRepository,
      userId,
    });
    return requireProjectedTimeline(
      toTimelineView({ eventsCount: 0, projection, timeline: created }),
    );
  }

  async deleteTimeline(
    userId: string,
    timelineId: string,
    query: DeleteTimelineQuery,
  ): Promise<TimelineDeletionResult> {
    const stamp = TRASH_RETENTION.stamp();
    const owned = await this.timelineRepository.findOwnedTimeline({ timelineId, userId });
    if (owned === null) {
      throw new NotFoundError("Timeline not found", {
        code: TIMELINE_ERROR_CODES.timelineNotFound,
      });
    }

    await this.transactionRunner.run(async (tx) => {
      await this.timelineRepository.acquireBookLock(owned.bookId, tx);
      const fresh = await this.timelineRepository.findOwnedTimeline({ timelineId, userId }, tx);
      if (fresh === null) {
        throw new NotFoundError("Timeline not found", {
          code: TIMELINE_ERROR_CODES.timelineNotFound,
        });
      }
      if (fresh.isDefault) {
        throw new ConflictError("The default timeline cannot be deleted", {
          code: TIMELINE_ERROR_CODES.defaultTimelineDelete,
        });
      }

      const eventCount = await this.timelineEventRepository.countInTimeline(timelineId, tx);
      if (query.expectedEventCount !== undefined && query.expectedEventCount !== eventCount) {
        throw timelineImpactChangedError({ eventCount });
      }
      if (eventCount === 0) {
        await this.timelineRepository.softDelete({ stamp, timelineId, userId }, tx);
        return;
      }

      await this.deleteNonEmptyTimeline({
        bookId: owned.bookId,
        query,
        stamp,
        timelineId,
        tx,
        userId,
      });
    });

    await this.purgeScheduler.schedule({ timelineId, userId });

    return {
      deletedAt: stamp.deletedAt.toISOString(),
      purgeAt: stamp.purgeAt.toISOString(),
      timelineId,
    };
  }

  async listTimelines({
    bookId,
    query,
    userId,
  }: {
    bookId: string;
    query: TimelineRevealQuery;
    userId: string;
  }): Promise<TimelineListView> {
    const context = await requireBookContext({
      bookId,
      repository: this.timelineRepository,
      userId,
    });

    let timelines = await this.timelineRepository.listWithCounts(bookId);
    if (timelines.length === 0) {
      await this.transactionRunner.run(async (tx) => {
        await this.timelineRepository.acquireBookLock(bookId, tx);
        await this.timelineRepository.ensureDefault(bookId, tx);
      });
      timelines = await this.timelineRepository.listWithCounts(bookId);
    }

    const projection = await loadLineProjection({
      bookId,
      reader: resolveTimelineReadingPosition(context),
      repository: this.timelineRepository,
      reveal: toTimelineRevealScope({
        revealAll: query.revealAll,
        revealTimelineId: query.revealTimelineId,
      }),
    });
    return {
      timelines: timelines.flatMap((timeline) => {
        const view = toTimelineView({ eventsCount: timeline._count.events, projection, timeline });
        return view === null ? [] : [view];
      }),
    };
  }

  async reorderTimelines(
    userId: string,
    bookId: string,
    input: ReorderTimelinesInput,
  ): Promise<TimelineListView> {
    await this.assertBookOwned(userId, bookId);

    await this.transactionRunner.run(async (tx) => {
      await this.timelineRepository.acquireBookLock(bookId, tx);
      const moving = await this.timelineRepository.findTimelineInBook(
        { bookId, timelineId: input.timelineId },
        tx,
      );
      if (moving === null) {
        throw new NotFoundError("Timeline not found", {
          code: TIMELINE_ERROR_CODES.timelineNotFound,
        });
      }
      assertNotStale({
        actual: moving.updatedAt,
        expected: input.expectedUpdatedAt,
        toError: timelineOrderChangedError,
      });

      const position = await this.resolveTimelinePosition({
        afterTimelineId: input.afterTimelineId,
        beforeTimelineId: input.beforeTimelineId,
        bookId,
        movingId: moving.id,
        tx,
      });
      await this.timelineRepository.setPosition({ position, timelineId: moving.id }, tx);
    });

    return this.listTimelines({ bookId, query: {}, userId });
  }

  async setDefault(
    userId: string,
    timelineId: string,
    input: SetDefaultTimelineInput,
  ): Promise<TimelineListView> {
    const owned = await this.timelineRepository.findOwnedTimeline({ timelineId, userId });
    if (owned === null) {
      throw new NotFoundError("Timeline not found", {
        code: TIMELINE_ERROR_CODES.timelineNotFound,
      });
    }

    await this.transactionRunner.run(async (tx) => {
      await this.timelineRepository.acquireBookLock(owned.bookId, tx);
      const fresh = await this.timelineRepository.findOwnedTimeline({ timelineId, userId }, tx);
      if (fresh === null) {
        throw new NotFoundError("Timeline not found", {
          code: TIMELINE_ERROR_CODES.timelineNotFound,
        });
      }
      assertNotStale({
        actual: fresh.updatedAt,
        expected: input.expectedUpdatedAt,
        toError: () =>
          new ConflictError("The timeline changed, reload and retry", {
            code: TIMELINE_ERROR_CODES.reorderConflict,
          }),
      });
      await this.timelineRepository.setDefault({ bookId: owned.bookId, timelineId }, tx);
    });

    return this.listTimelines({ bookId: owned.bookId, query: {}, userId });
  }

  async summary(userId: string, bookId: string): Promise<TimelineSummaryView> {
    await this.assertBookOwned(userId, bookId);
    const timelines = await this.timelineRepository.listWithCounts(bookId);
    const entries = timelines.map((timeline) => ({
      eventsCount: timeline._count.events,
      timelineId: timeline.id,
    }));
    return {
      timelines: entries,
      totalEvents: entries.reduce((total, entry) => total + entry.eventsCount, 0),
    };
  }

  async updateTimeline(
    userId: string,
    timelineId: string,
    input: UpdateTimelineInput,
  ): Promise<TimelineView> {
    const owned = await this.timelineRepository.findOwnedTimeline({ timelineId, userId });
    if (owned === null) {
      throw new NotFoundError("Timeline not found", {
        code: TIMELINE_ERROR_CODES.timelineNotFound,
      });
    }

    const fields: UpdateTimelineFields = {};
    if (input.name !== undefined) {
      fields.name = input.name;
    }
    if (input.description !== undefined) {
      fields.description = emptyToNull(input.description);
    }
    if (input.colorKey !== undefined) {
      fields.colorKey = input.colorKey;
    }

    let updated: TimelineRow;
    try {
      updated = await this.timelineRepository.update({ fields, timelineId });
    } catch (error) {
      throw this.mapUniqueNameError(error);
    }

    const [eventsCount, projection] = await Promise.all([
      this.timelineEventRepository.countInTimeline(timelineId),
      loadWriteLineProjection({
        bookId: owned.bookId,
        repository: this.timelineRepository,
        userId,
      }),
    ]);
    return requireProjectedTimeline(toTimelineView({ eventsCount, projection, timeline: updated }));
  }

  private async assertBookOwned(userId: string, bookId: string): Promise<void> {
    await this.bookAccess.assertOwned({
      bookId,
      notFoundCode: TIMELINE_ERROR_CODES.bookNotFound,
      userId,
    });
  }

  private async deleteNonEmptyTimeline({
    bookId,
    query,
    stamp,
    timelineId,
    tx,
    userId,
  }: {
    bookId: string;
    query: DeleteTimelineQuery;
    stamp: TrashStamp;
    timelineId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    if (query.strategy === undefined) {
      throw new ValidationError("A delete strategy is required for a timeline with events", {
        code: TIMELINE_ERROR_CODES.deleteStrategyRequired,
      });
    }
    if (query.strategy === "delete") {
      await this.timelineRepository.softDelete({ stamp, timelineId, userId }, tx);
      return;
    }

    if (query.targetTimelineId === undefined || query.targetTimelineId === timelineId) {
      throw new ValidationError("A different target timeline is required to move events", {
        code: TIMELINE_ERROR_CODES.targetTimelineRequired,
      });
    }
    const target = await this.timelineRepository.findTimelineInBook(
      { bookId, timelineId: query.targetTimelineId },
      tx,
    );
    if (target === null) {
      throw new ValidationError("The target timeline does not belong to this book", {
        code: TIMELINE_ERROR_CODES.invalidTargetTimeline,
      });
    }
    const baseOrder = (await this.timelineEventRepository.maxTimelineOrder(target.id, tx)) ?? 0;
    await this.timelineEventRepository.moveAllEvents(
      { baseOrder, fromTimelineId: timelineId, toTimelineId: target.id },
      tx,
    );
    await this.timelineRepository.softDelete({ stamp, timelineId, userId }, tx);
  }

  private mapUniqueNameError(error: unknown): unknown {
    if (isUniqueConstraintError(error)) {
      return new ConflictError("A timeline with this name already exists for this book", {
        code: TIMELINE_ERROR_CODES.duplicateName,
      });
    }
    return error;
  }

  private neighborTimelineIndex({
    movingId,
    neighborId,
    otherLines,
  }: {
    movingId: string;
    neighborId: string | undefined;
    otherLines: readonly { id: string }[];
  }): Nullable<number> {
    if (neighborId === undefined) {
      return null;
    }
    if (neighborId === movingId) {
      throw new ValidationError("A timeline cannot be positioned relative to itself", {
        code: TIMELINE_ERROR_CODES.invalidNeighbor,
      });
    }
    const index = otherLines.findIndex((line) => line.id === neighborId);
    if (index === -1) {
      throw new ValidationError("The neighbor timeline does not belong to this book", {
        code: TIMELINE_ERROR_CODES.invalidNeighbor,
      });
    }
    return index;
  }

  private async resolveNeighborPositions({
    afterTimelineId,
    beforeTimelineId,
    bookId,
    movingId,
    tx,
  }: {
    afterTimelineId: string | undefined;
    beforeTimelineId: string | undefined;
    bookId: string;
    movingId: string;
    tx: Prisma.TransactionClient;
  }): Promise<{ after: Nullable<number>; before: Nullable<number> }> {
    const lines = await this.timelineRepository.listPositions(bookId, tx);
    const otherLines = lines.filter((line) => line.id !== movingId);
    const afterIndex = this.neighborTimelineIndex({
      movingId,
      neighborId: afterTimelineId,
      otherLines,
    });
    const beforeIndex = this.neighborTimelineIndex({
      movingId,
      neighborId: beforeTimelineId,
      otherLines,
    });

    if (afterIndex !== null && beforeIndex !== null && beforeIndex !== afterIndex + 1) {
      throw timelineOrderChangedError();
    }

    const insertionIndex = afterIndex === null ? beforeIndex : afterIndex + 1;
    if (insertionIndex === null) {
      return { after: null, before: null };
    }
    return {
      after: otherLines[insertionIndex - 1]?.position ?? null,
      before: otherLines[insertionIndex]?.position ?? null,
    };
  }

  private async resolveTimelinePosition({
    afterTimelineId,
    beforeTimelineId,
    bookId,
    movingId,
    tx,
  }: {
    afterTimelineId: string | undefined;
    beforeTimelineId: string | undefined;
    bookId: string;
    movingId: string;
    tx: Prisma.TransactionClient;
  }): Promise<number> {
    const compute = async (): Promise<Nullable<number>> => {
      const neighbors = await this.resolveNeighborPositions({
        afterTimelineId,
        beforeTimelineId,
        bookId,
        movingId,
        tx,
      });
      const result = computeSparsePosition(neighbors);
      return result.ok ? result.position : null;
    };

    const first = await compute();
    if (first !== null) {
      return first;
    }
    await this.timelineRepository.rebalancePositions(bookId, tx);
    const second = await compute();
    if (second !== null) {
      return second;
    }
    throw timelineOrderChangedError();
  }
}

function timelineImpactChangedError(details: TimelineImpactChangedDetails): ConflictError {
  return new ConflictError("The timeline events changed since the deletion was confirmed", {
    code: TIMELINE_ERROR_CODES.impactChanged,
    details,
  });
}

function timelineOrderChangedError(): ConflictError {
  return new ConflictError("The timeline order changed, reload and retry", {
    code: TIMELINE_ERROR_CODES.reorderConflict,
  });
}
