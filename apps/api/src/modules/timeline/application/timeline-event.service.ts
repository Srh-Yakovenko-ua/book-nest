import type {
  CreateTimelineEventInput,
  Nullable,
  Paginator,
  TimelineEventDetailView,
  TimelineEventsQuery,
  TimelineEventView,
  TimelineOverviewQuery,
  TimelineOverviewView,
  TimelineRevealQuery,
  UpdateTimelineEventInput,
} from "@app/shared";

import { normalizeSearch, resolveTimelineReadingPosition, TIMELINE_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { UpdateEventFields } from "../domain/timeline-fields.js";
import type {
  EventScalarRow,
  EventsFilter,
  EventViewRow,
} from "../infrastructure/timeline-event.repository.js";
import type { BookReadingContext } from "../infrastructure/timeline.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { NotFoundError, ValidationError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { isRecordNotFoundError } from "../../../core/prisma-errors.js";
import { assertPageWithinBook } from "../domain/assert-page-within-book.js";
import { NO_REVEAL, toTimelineRevealScope } from "../domain/event-visibility.js";
import { importanceRank, resolveImportanceFilter } from "../domain/importance.js";
import { appendPosition } from "../domain/sparse-position.js";
import { applyTextFields, emptyToNull } from "../domain/timeline-fields.js";
import { exposedLineIds } from "../domain/timeline-line-projection.js";
import { buildTimelineOverview } from "../domain/timeline-overview.js";
import { toEventDetailView, toEventView } from "../domain/timeline.mapper.js";
import { TimelineEventRepository } from "../infrastructure/timeline-event.repository.js";
import { TimelineRepository } from "../infrastructure/timeline.repository.js";
import { requireOwnedEvent } from "./require-owned-event.js";
import {
  loadLineProjection,
  loadWriteLineProjection,
  requireBookContext,
  requireProjectedEvent,
} from "./timeline-line-projection.loader.js";

@Injectable()
export class TimelineEventService {
  constructor(
    private readonly timelineRepository: TimelineRepository,
    private readonly timelineEventRepository: TimelineEventRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async createEvent(
    userId: string,
    bookId: string,
    input: CreateTimelineEventInput,
  ): Promise<TimelineEventView> {
    const context = await this.requireBookContext(userId, bookId);

    const created = await this.transactionRunner.run(async (tx) => {
      await this.timelineRepository.acquireBookLock(bookId, tx);
      await this.timelineRepository.ensureDefault(bookId, tx);
      const timelineId = await this.resolveTimelineId({ bookId, timelineId: input.timelineId, tx });

      assertPageWithinBook({
        pageNumber: input.pageNumber ?? null,
        pagesCount: context.pagesCount,
      });
      const resolvedByEventId = await this.resolveResolvedBy({
        bookId,
        eventId: null,
        resolvedByEventId: input.resolvedByEventId,
        tx,
      });

      const bookOrder = appendPosition(await this.timelineEventRepository.maxBookOrder(bookId, tx));
      const timelineOrder = appendPosition(
        await this.timelineEventRepository.maxTimelineOrder(timelineId, tx),
      );

      return this.timelineEventRepository.create(
        {
          bookId,
          bookOrder,
          chapter: emptyToNull(input.chapter),
          description: emptyToNull(input.description),
          eventType: input.eventType,
          importance: input.importance,
          importanceRank: importanceRank(input.importance),
          isSpoiler: input.isSpoiler,
          location: emptyToNull(input.location),
          pageNumber: input.pageNumber ?? null,
          personalNote: emptyToNull(input.personalNote),
          resolvedByEventId,
          storyTime: emptyToNull(input.storyTime),
          summary: emptyToNull(input.summary),
          threadStatus: input.threadStatus ?? null,
          timelineId,
          timelineOrder,
          title: input.title,
        },
        tx,
      );
    });

    const projection = await loadLineProjection({
      bookId,
      reader: resolveTimelineReadingPosition(context),
      repository: this.timelineRepository,
      reveal: NO_REVEAL,
    });
    return requireProjectedEvent(toEventView({ projection, row: created }));
  }

  async deleteEvent(userId: string, eventId: string): Promise<void> {
    await this.requireOwnedEvent(userId, eventId);
    const removed = await this.timelineEventRepository.deleteEvent(eventId);
    if (removed === 0) {
      throw new NotFoundError("Event not found", { code: TIMELINE_ERROR_CODES.eventNotFound });
    }
  }

  async getEvent({
    eventId,
    query,
    userId,
  }: {
    eventId: string;
    query: TimelineRevealQuery;
    userId: string;
  }): Promise<TimelineEventDetailView> {
    const detail = await this.timelineEventRepository.findOwnedDetail({ eventId, userId });
    if (detail === null) {
      throw new NotFoundError("Event not found", { code: TIMELINE_ERROR_CODES.eventNotFound });
    }
    const context = await this.requireBookContext(userId, detail.bookId);
    const projection = await loadLineProjection({
      bookId: detail.bookId,
      reader: resolveTimelineReadingPosition(context),
      repository: this.timelineRepository,
      reveal: toTimelineRevealScope({
        revealAll: query.revealAll,
        revealTimelineId: query.revealTimelineId,
      }),
    });
    return requireProjectedEvent(toEventDetailView({ projection, row: detail }));
  }

  async listEvents(
    userId: string,
    bookId: string,
    query: TimelineEventsQuery,
  ): Promise<Paginator<TimelineEventView>> {
    const context = await this.requireBookContext(userId, bookId);
    const reader = resolveTimelineReadingPosition(context);
    const reveal = toTimelineRevealScope({
      revealAll: query.revealAll,
      revealTimelineId: query.revealTimelineId,
    });
    const projection = await loadLineProjection({
      bookId,
      reader,
      repository: this.timelineRepository,
      reveal,
    });
    const filter: EventsFilter = {
      bookId,
      eventTypes: query.eventType,
      exposedLineIds: exposedLineIds(projection),
      importances: resolveImportanceFilter({
        importance: query.importance,
        important: query.important,
        keyOnly: query.keyOnly,
      }),
      recap: query.recap ?? false,
      search: normalizeSearch(query.search),
      timelineId: query.timelineId,
      unresolved: query.unresolved ?? false,
      visibility: { reader, reveal },
      withoutChapter: query.withoutChapter ?? false,
    };

    const [items, totalCount] = await Promise.all([
      this.timelineEventRepository.listEvents({
        ...filter,
        sort: query.sort,
        ...pageSlice({ pageNumber: query.pageNumber, pageSize: query.pageSize }),
      }),
      this.timelineEventRepository.countEvents(filter),
    ]);

    return buildPaginator({
      items: items.flatMap((row) => {
        const view = toEventView({ projection, row });
        return view === null ? [] : [view];
      }),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async overview({
    bookId,
    query,
    userId,
  }: {
    bookId: string;
    query: TimelineOverviewQuery;
    userId: string;
  }): Promise<TimelineOverviewView> {
    const context = await this.requireBookContext(userId, bookId);
    const readingPosition = resolveTimelineReadingPosition(context);
    const reveal = toTimelineRevealScope({
      revealAll: query.revealAll,
      revealTimelineId: query.revealTimelineId,
    });
    const [aggregate, timelines, projection] = await Promise.all([
      this.timelineEventRepository.aggregateOverview({
        bookId,
        visibility: { reader: readingPosition, reveal },
      }),
      this.timelineRepository.listWithCounts(bookId),
      loadLineProjection({
        bookId,
        reader: readingPosition,
        repository: this.timelineRepository,
        reveal,
      }),
    ]);

    return buildTimelineOverview({
      aggregate,
      projection,
      readingPosition,
      timelines: timelines.map((timeline) => ({
        colorKey: timeline.colorKey,
        eventsCount: timeline._count.events,
        id: timeline.id,
        name: timeline.name,
      })),
    });
  }

  async updateEvent(
    userId: string,
    eventId: string,
    input: UpdateTimelineEventInput,
  ): Promise<TimelineEventView> {
    const event = await this.requireOwnedEvent(userId, eventId);

    const fields: UpdateEventFields = {};
    applyTextFields({ fields, input });
    if (input.eventType !== undefined) {
      fields.eventType = input.eventType;
    }
    if (input.importance !== undefined) {
      fields.importance = input.importance;
      fields.importanceRank = importanceRank(input.importance);
    }
    if (input.isSpoiler !== undefined) {
      fields.isSpoiler = input.isSpoiler;
    }
    if (input.threadStatus !== undefined) {
      fields.threadStatus = input.threadStatus ?? null;
    }
    if (input.pageNumber !== undefined) {
      const pageNumber = input.pageNumber ?? null;
      if (pageNumber !== null) {
        const context = await this.requireBookContext(userId, event.bookId);
        assertPageWithinBook({ pageNumber, pagesCount: context.pagesCount });
      }
      fields.pageNumber = pageNumber;
    }
    if (input.resolvedByEventId !== undefined) {
      fields.resolvedByEventId = await this.resolveResolvedBy({
        bookId: event.bookId,
        eventId,
        resolvedByEventId: input.resolvedByEventId,
      });
    }

    const updated = await this.writeEventUpdate({ eventId, fields });
    const projection = await loadWriteLineProjection({
      bookId: updated.bookId,
      repository: this.timelineRepository,
      userId,
    });
    return requireProjectedEvent(toEventView({ projection, row: updated }));
  }

  private requireBookContext(userId: string, bookId: string): Promise<BookReadingContext> {
    return requireBookContext({ bookId, repository: this.timelineRepository, userId });
  }

  private requireOwnedEvent(
    userId: string,
    eventId: string,
    client?: Prisma.TransactionClient,
  ): Promise<EventScalarRow> {
    return requireOwnedEvent({
      client,
      eventId,
      repository: this.timelineEventRepository,
      userId,
    });
  }

  private async resolveResolvedBy({
    bookId,
    eventId,
    resolvedByEventId,
    tx,
  }: {
    bookId: string;
    eventId: Nullable<string>;
    resolvedByEventId: Nullable<string> | undefined;
    tx?: Prisma.TransactionClient;
  }): Promise<Nullable<string>> {
    if (resolvedByEventId === undefined || resolvedByEventId === null) {
      return null;
    }
    if (resolvedByEventId === eventId) {
      throw new ValidationError("An event cannot resolve itself", {
        code: TIMELINE_ERROR_CODES.invalidResolvedBy,
      });
    }
    const target = await this.timelineEventRepository.findEventInBook(
      { bookId, eventId: resolvedByEventId },
      tx,
    );
    if (target === null) {
      throw new ValidationError("The resolving event must belong to the same book", {
        code: TIMELINE_ERROR_CODES.invalidResolvedBy,
      });
    }
    return resolvedByEventId;
  }

  private async resolveTimelineId({
    bookId,
    timelineId,
    tx,
  }: {
    bookId: string;
    timelineId: string | undefined;
    tx: Prisma.TransactionClient;
  }): Promise<string> {
    if (timelineId !== undefined) {
      const timeline = await this.timelineRepository.findTimelineInBook({ bookId, timelineId }, tx);
      if (timeline === null) {
        throw new ValidationError("The timeline does not belong to this book", {
          code: TIMELINE_ERROR_CODES.invalidTargetTimeline,
        });
      }
      return timeline.id;
    }
    const defaultTimeline = await this.timelineRepository.findDefaultTimeline(bookId, tx);
    if (defaultTimeline === null) {
      throw new NotFoundError("Timeline not found", {
        code: TIMELINE_ERROR_CODES.timelineNotFound,
      });
    }
    return defaultTimeline.id;
  }

  private async writeEventUpdate({
    eventId,
    fields,
  }: {
    eventId: string;
    fields: UpdateEventFields;
  }): Promise<EventViewRow> {
    try {
      return await this.timelineEventRepository.update({ eventId, fields });
    } catch (error) {
      if (isRecordNotFoundError(error)) {
        throw new NotFoundError("Event not found", { code: TIMELINE_ERROR_CODES.eventNotFound });
      }
      throw error;
    }
  }
}
