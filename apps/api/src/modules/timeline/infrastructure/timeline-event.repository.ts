import type { Nullable, TimelineEventSort } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { EventVisibility } from "../domain/event-visibility.js";
import type { UpdateEventFields } from "../domain/timeline-fields.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { timelineEventsOrderBy } from "../domain/event-sort.js";
import { TIMELINE_POSITION_STEP } from "../domain/sparse-position.js";
import {
  type EventVisibilityWhere,
  restrictToVisible,
  unmarkedEventWhere,
  visibleEventWhere,
} from "./timeline-event-visibility.js";

const THREAD_STATUS = {
  open: "open",
  resolved: "resolved",
} as const;

const eventGuardSelect = {
  select: { bookId: true, isSpoiler: true, pageNumber: true, timelineId: true, updatedAt: true },
} satisfies Prisma.BookTimelineEventDefaultArgs;

const eventViewArgs = {
  include: {
    resolvedBy: eventGuardSelect,
    timeline: { select: { colorKey: true, name: true } },
  },
} satisfies Prisma.BookTimelineEventDefaultArgs;

const eventPreviewSelect = {
  select: {
    bookId: true,
    bookOrder: true,
    chapter: true,
    id: true,
    isSpoiler: true,
    pageNumber: true,
    timeline: { select: { name: true } },
    timelineId: true,
    title: true,
    updatedAt: true,
  },
} satisfies Prisma.BookTimelineEventDefaultArgs;

const eventDetailArgs = {
  include: {
    incomingRelations: {
      select: { id: true, relationType: true, sourceEvent: eventPreviewSelect },
    },
    outgoingRelations: {
      select: { id: true, relationType: true, targetEvent: eventPreviewSelect },
    },
    resolvedBy: eventPreviewSelect,
    resolves: eventPreviewSelect,
    timeline: { select: { colorKey: true, name: true } },
  },
} satisfies Prisma.BookTimelineEventDefaultArgs;

const createdRelationArgs = {
  select: {
    createdAt: true,
    id: true,
    relationType: true,
    sourceEventId: true,
    targetEvent: eventPreviewSelect,
    targetEventId: true,
  },
} satisfies Prisma.BookTimelineEventRelationDefaultArgs;

export type CreatedRelationRow = Prisma.BookTimelineEventRelationGetPayload<
  typeof createdRelationArgs
>;
export type CreateEventData = {
  bookId: string;
  bookOrder: number;
  chapter: Nullable<string>;
  description: Nullable<string>;
  eventType: string;
  importance: string;
  importanceRank: number;
  isSpoiler: boolean;
  location: Nullable<string>;
  pageNumber: Nullable<number>;
  personalNote: Nullable<string>;
  resolvedByEventId: Nullable<string>;
  storyTime: Nullable<string>;
  summary: Nullable<string>;
  threadStatus: Nullable<string>;
  timelineId: string;
  timelineOrder: number;
  title: string;
};
export type EventDetailRow = Prisma.BookTimelineEventGetPayload<typeof eventDetailArgs>;
export type EventNeighborRow = {
  bookOrder: number;
  timelineId: string;
  timelineOrder: number;
};

export type EventPositionScope =
  { bookId: string; kind: "book" } | { kind: "timeline"; timelineId: string };

export type EventScalarRow = Prisma.BookTimelineEventGetPayload<Record<string, never>>;

export type EventsFilter = {
  bookId: string;
  eventTypes: string[] | undefined;
  exposedLineIds: string[];
  importances: string[] | undefined;
  recap: boolean;
  search: string | undefined;
  timelineId: string | undefined;
  unresolved: boolean;
  visibility: EventVisibility;
  withoutChapter: boolean;
};

export type EventViewRow = Prisma.BookTimelineEventGetPayload<typeof eventViewArgs>;

export type TimelineOverviewAggregate = {
  byImportance: { count: number; importance: string }[];
  byType: { count: number; eventType: string }[];
  chapterDensity: { chapter: Nullable<string>; count: number }[];
  resolvedCount: number;
  totalEvents: number;
  unmarkedPageCounts: { count: number; pageNumber: Nullable<number> }[];
  unresolvedCount: number;
};

type EventWhere = Prisma.BookTimelineEventWhereInput;

type ListEventsInput = EventsFilter & {
  skip: number;
  sort: TimelineEventSort;
  take: number;
};

@Injectable()
export class TimelineEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  async aggregateOverview({
    bookId,
    visibility,
  }: {
    bookId: string;
    visibility: EventVisibility;
  }): Promise<TimelineOverviewAggregate> {
    const bookEvents: EventWhere = { bookId, timeline: SOFT_DELETE_SCOPE.active };
    const visible = visibleEventWhere(visibility);
    const visibleEvents = restrictToVisible({ visibility: visible, where: bookEvents });
    const unmarkedEvents = restrictToVisible({
      visibility: unmarkedEventWhere(visibility.reveal),
      where: bookEvents,
    });

    const [totalEvents, threadRows, byTypeRows, byImportanceRows, chapterRows, pageRows] =
      await Promise.all([
        this.prisma.bookTimelineEvent.count({ where: bookEvents }),
        this.prisma.bookTimelineEvent.groupBy({
          _count: { _all: true },
          by: ["threadStatus"],
          where: {
            AND: [
              visibleEvents,
              { OR: [{ threadStatus: THREAD_STATUS.open }, resolvedThreadWhere(visible)] },
            ],
          },
        }),
        this.prisma.bookTimelineEvent.groupBy({
          _count: { _all: true },
          by: ["eventType"],
          where: visibleEvents,
        }),
        this.prisma.bookTimelineEvent.groupBy({
          _count: { _all: true },
          by: ["importance"],
          where: visibleEvents,
        }),
        this.prisma.bookTimelineEvent.groupBy({
          _count: { _all: true },
          by: ["chapter"],
          orderBy: { chapter: "asc" },
          where: visibleEvents,
        }),
        this.prisma.bookTimelineEvent.groupBy({
          _count: { _all: true },
          by: ["pageNumber"],
          where: unmarkedEvents,
        }),
      ]);

    const threadCount = (status: string): number =>
      threadRows.find((row) => row.threadStatus === status)?._count._all ?? 0;

    return {
      byImportance: byImportanceRows.map((row) => ({
        count: row._count._all,
        importance: row.importance,
      })),
      byType: byTypeRows.map((row) => ({ count: row._count._all, eventType: row.eventType })),
      chapterDensity: chapterRows.map((row) => ({ chapter: row.chapter, count: row._count._all })),
      resolvedCount: threadCount(THREAD_STATUS.resolved),
      totalEvents,
      unmarkedPageCounts: pageRows.map((row) => ({
        count: row._count._all,
        pageNumber: row.pageNumber,
      })),
      unresolvedCount: threadCount(THREAD_STATUS.open),
    };
  }

  countEvents(filter: EventsFilter): Promise<number> {
    return this.prisma.bookTimelineEvent.count({ where: buildEventsWhere(filter) });
  }

  countInTimeline(
    timelineId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.bookTimelineEvent.count({ where: { timelineId } });
  }

  create(
    data: CreateEventData,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<EventViewRow> {
    return client.bookTimelineEvent.create({ data, ...eventViewArgs });
  }

  createRelation(
    data: { relationType: string; sourceEventId: string; targetEventId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<CreatedRelationRow> {
    return client.bookTimelineEventRelation.create({ data, ...createdRelationArgs });
  }

  async deleteEvent(
    eventId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const deleted = await client.bookTimelineEvent.deleteMany({ where: { id: eventId } });
    return deleted.count;
  }

  async deleteRelation(relationId: string): Promise<number> {
    const result = await this.prisma.bookTimelineEventRelation.deleteMany({
      where: { id: relationId },
    });
    return result.count;
  }

  findEventInBook(
    { bookId, eventId }: { bookId: string; eventId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<{ id: string }>> {
    return client.bookTimelineEvent.findFirst({
      select: { id: true },
      where: { bookId, id: eventId, timeline: SOFT_DELETE_SCOPE.active },
    });
  }

  findNeighbor(
    { bookId, eventId }: { bookId: string; eventId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<EventNeighborRow>> {
    return client.bookTimelineEvent.findFirst({
      select: { bookOrder: true, timelineId: true, timelineOrder: true },
      where: { bookId, id: eventId },
    });
  }

  findOwnedDetail({
    eventId,
    userId,
  }: {
    eventId: string;
    userId: string;
  }): Promise<Nullable<EventDetailRow>> {
    return this.prisma.bookTimelineEvent.findFirst({
      where: {
        book: { ...SOFT_DELETE_SCOPE.active, userId },
        id: eventId,
        timeline: SOFT_DELETE_SCOPE.active,
      },
      ...eventDetailArgs,
    });
  }

  findOwnedEvent(
    { eventId, userId }: { eventId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<EventScalarRow>> {
    return client.bookTimelineEvent.findFirst({
      where: {
        book: { ...SOFT_DELETE_SCOPE.active, userId },
        id: eventId,
        timeline: SOFT_DELETE_SCOPE.active,
      },
    });
  }

  findOwnedRelation({
    relationId,
    userId,
  }: {
    relationId: string;
    userId: string;
  }): Promise<Nullable<{ id: string }>> {
    return this.prisma.bookTimelineEventRelation.findFirst({
      select: { id: true },
      where: {
        id: relationId,
        sourceEvent: { book: { ...SOFT_DELETE_SCOPE.active, userId } },
      },
    });
  }

  async findTimelineOrderInTimeline(
    { eventId, timelineId }: { eventId: string; timelineId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    const neighbor = await client.bookTimelineEvent.findFirst({
      select: { timelineOrder: true },
      where: { id: eventId, timelineId },
    });
    return neighbor?.timelineOrder ?? null;
  }

  async listEvents({ skip, sort, take, ...filter }: ListEventsInput): Promise<EventViewRow[]> {
    const where = buildEventsWhere(filter);
    const visible = visibleEventWhere(filter.visibility);
    if (sort !== "importance" || visible.kind === "every") {
      return this.findEventViews({ orderBy: timelineEventsOrderBy(sort), skip, take, where });
    }

    const rankedWhere: EventWhere = { AND: [where, visible.where] };
    const rankedCount = await this.prisma.bookTimelineEvent.count({ where: rankedWhere });
    const ranked =
      skip < rankedCount
        ? await this.findEventViews({
            orderBy: timelineEventsOrderBy("importance"),
            skip,
            take,
            where: rankedWhere,
          })
        : [];
    const remaining = take - ranked.length;
    if (remaining <= 0) {
      return ranked;
    }

    const neutral = await this.findEventViews({
      orderBy: timelineEventsOrderBy("book_order"),
      skip: Math.max(0, skip - rankedCount),
      take: remaining,
      where: { AND: [where, { NOT: visible.where }] },
    });
    return [...ranked, ...neutral];
  }

  async maxBookOrder(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    const aggregate = await client.bookTimelineEvent.aggregate({
      _max: { bookOrder: true },
      where: { bookId },
    });
    return aggregate._max.bookOrder;
  }

  async maxTimelineOrder(
    timelineId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    const aggregate = await client.bookTimelineEvent.aggregate({
      _max: { timelineOrder: true },
      where: { timelineId },
    });
    return aggregate._max.timelineOrder;
  }

  async moveAllEvents(
    {
      baseOrder,
      fromTimelineId,
      toTimelineId,
    }: {
      baseOrder: number;
      fromTimelineId: string;
      toTimelineId: string;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRaw`
      WITH ordered AS (
        SELECT id, row_number() OVER (ORDER BY timeline_order, id) AS rn
        FROM book_timeline_events
        WHERE timeline_id = ${fromTimelineId}::uuid
      )
      UPDATE book_timeline_events target
      SET timeline_id = ${toTimelineId}::uuid,
          timeline_order = (${baseOrder} + ordered.rn * ${TIMELINE_POSITION_STEP})::int
      FROM ordered
      WHERE target.id = ordered.id
    `;
  }

  moveEvent(
    {
      eventId,
      timelineId,
      timelineOrder,
    }: {
      eventId: string;
      timelineId: string;
      timelineOrder: number;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<EventViewRow> {
    return client.bookTimelineEvent.update({
      data: { timelineId, timelineOrder },
      where: { id: eventId },
      ...eventViewArgs,
    });
  }

  async nextOrder(
    {
      excludeEventId,
      order,
      scope,
    }: { excludeEventId: string; order: number; scope: EventPositionScope },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    if (scope.kind === "book") {
      const row = await client.bookTimelineEvent.findFirst({
        orderBy: { bookOrder: "asc" },
        select: { bookOrder: true },
        where: { bookId: scope.bookId, bookOrder: { gt: order }, id: { not: excludeEventId } },
      });
      return row?.bookOrder ?? null;
    }
    const row = await client.bookTimelineEvent.findFirst({
      orderBy: { timelineOrder: "asc" },
      select: { timelineOrder: true },
      where: {
        id: { not: excludeEventId },
        timelineId: scope.timelineId,
        timelineOrder: { gt: order },
      },
    });
    return row?.timelineOrder ?? null;
  }

  async prevOrder(
    {
      excludeEventId,
      order,
      scope,
    }: { excludeEventId: string; order: number; scope: EventPositionScope },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    if (scope.kind === "book") {
      const row = await client.bookTimelineEvent.findFirst({
        orderBy: { bookOrder: "desc" },
        select: { bookOrder: true },
        where: { bookId: scope.bookId, bookOrder: { lt: order }, id: { not: excludeEventId } },
      });
      return row?.bookOrder ?? null;
    }
    const row = await client.bookTimelineEvent.findFirst({
      orderBy: { timelineOrder: "desc" },
      select: { timelineOrder: true },
      where: {
        id: { not: excludeEventId },
        timelineId: scope.timelineId,
        timelineOrder: { lt: order },
      },
    });
    return row?.timelineOrder ?? null;
  }

  async rebalanceBookOrder(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRaw`
      WITH ordered AS (
        SELECT id, row_number() OVER (ORDER BY book_order, id) AS rn
        FROM book_timeline_events
        WHERE book_id = ${bookId}::uuid
      )
      UPDATE book_timeline_events target
      SET book_order = (-ordered.rn)::int
      FROM ordered
      WHERE target.id = ordered.id
    `;
    await client.$executeRaw`
      UPDATE book_timeline_events
      SET book_order = ((-book_order) * ${TIMELINE_POSITION_STEP})::int
      WHERE book_id = ${bookId}::uuid
    `;
  }

  async rebalanceTimelineOrder(
    timelineId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRaw`
      WITH ordered AS (
        SELECT id, row_number() OVER (ORDER BY timeline_order, id) AS rn
        FROM book_timeline_events
        WHERE timeline_id = ${timelineId}::uuid
      )
      UPDATE book_timeline_events target
      SET timeline_order = (-ordered.rn)::int
      FROM ordered
      WHERE target.id = ordered.id
    `;
    await client.$executeRaw`
      UPDATE book_timeline_events
      SET timeline_order = ((-timeline_order) * ${TIMELINE_POSITION_STEP})::int
      WHERE timeline_id = ${timelineId}::uuid
    `;
  }

  relationExists({
    relationType,
    sourceEventId,
    targetEventId,
  }: {
    relationType: string;
    sourceEventId: string;
    targetEventId: string;
  }): Promise<Nullable<{ id: string }>> {
    return this.prisma.bookTimelineEventRelation.findFirst({
      select: { id: true },
      where: { relationType, sourceEventId, targetEventId },
    });
  }

  setBookOrder(
    { bookOrder, eventId }: { bookOrder: number; eventId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<EventViewRow> {
    return client.bookTimelineEvent.update({
      data: { bookOrder },
      where: { id: eventId },
      ...eventViewArgs,
    });
  }

  setTimelineOrder(
    { eventId, timelineOrder }: { eventId: string; timelineOrder: number },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<EventViewRow> {
    return client.bookTimelineEvent.update({
      data: { timelineOrder },
      where: { id: eventId },
      ...eventViewArgs,
    });
  }

  update(
    { eventId, fields }: { eventId: string; fields: UpdateEventFields },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<EventViewRow> {
    return client.bookTimelineEvent.update({
      data: fields,
      where: { id: eventId },
      ...eventViewArgs,
    });
  }

  private findEventViews({
    orderBy,
    skip,
    take,
    where,
  }: {
    orderBy: Prisma.BookTimelineEventOrderByWithRelationInput[];
    skip: number;
    take: number;
    where: EventWhere;
  }): Promise<EventViewRow[]> {
    return this.prisma.bookTimelineEvent.findMany({ orderBy, skip, take, where, ...eventViewArgs });
  }
}

function buildEventsWhere(filter: EventsFilter): EventWhere {
  const where: EventWhere = {
    bookId: filter.bookId,
    timeline: SOFT_DELETE_SCOPE.active,
  };
  if (filter.timelineId !== undefined) {
    where.timelineId = filter.timelineId;
  }

  const narrativeFilters = buildNarrativeFilters(filter);
  if (narrativeFilters.length === 0) {
    return where;
  }
  return restrictToVisible({
    visibility: visibleEventWhere(filter.visibility),
    where: { ...where, AND: narrativeFilters },
  });
}

function buildNarrativeFilters(filter: EventsFilter): EventWhere[] {
  const filters: EventWhere[] = [];
  const readerPage = filter.visibility.reader.currentPage;

  if (filter.eventTypes !== undefined) {
    filters.push({ eventType: { in: filter.eventTypes } });
  }
  if (filter.importances !== undefined) {
    filters.push({ importance: { in: filter.importances } });
  }
  if (filter.unresolved) {
    filters.push({ threadStatus: THREAD_STATUS.open });
  }
  if (filter.withoutChapter) {
    filters.push({ chapter: null });
  }
  if (filter.recap && readerPage !== null) {
    filters.push({ pageNumber: { lte: readerPage, not: null } });
  }
  if (filter.search !== undefined) {
    filters.push({
      OR: buildSearchConditions({ exposedLineIds: filter.exposedLineIds, search: filter.search }),
    });
  }
  return filters;
}

function buildSearchConditions({
  exposedLineIds,
  search,
}: {
  exposedLineIds: string[];
  search: string;
}): EventWhere[] {
  const contains = { contains: search, mode: "insensitive" } as const;
  return [
    { title: contains },
    { summary: contains },
    { description: contains },
    { chapter: contains },
    { location: contains },
    { timeline: { name: contains }, timelineId: { in: exposedLineIds } },
  ];
}

function resolvedThreadWhere(visible: EventVisibilityWhere): EventWhere {
  if (visible.kind === "every") {
    return { threadStatus: THREAD_STATUS.resolved };
  }
  return {
    AND: [
      { threadStatus: THREAD_STATUS.resolved },
      { OR: [{ resolvedByEventId: null }, { resolvedBy: { is: visible.where } }] },
    ],
  };
}
