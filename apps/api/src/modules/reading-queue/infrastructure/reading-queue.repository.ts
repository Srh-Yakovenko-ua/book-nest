import type { Nullable, ReadingQueueQuery } from "@app/shared";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type { Prisma } from "../../../generated/prisma/client.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { acquireUserQueueLock } from "../../../core/database/queue-lock.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { type BookWithRelations, buildLibraryWhere, withRelations } from "../../books/index.js";

function buildQueueWhere({
  query,
  userId,
}: {
  query: ReadingQueueQuery | undefined;
  userId: string;
}): Prisma.BookWhereInput {
  if (query === undefined) {
    return { ...SOFT_DELETE_SCOPE.active, queuePosition: { not: null }, userId };
  }

  return buildLibraryWhere({
    ageCategories: query.ageCategory,
    authorIds: query.author,
    bookType: query.bookType,
    formats: query.format,
    genreKeys: query.genre,
    hasCover: query.hasCover,
    inQueue: true,
    languages: query.language,
    ownershipStatuses: query.owner,
    pagesMax: query.pagesMax,
    pagesMin: query.pagesMin,
    publisherIds: query.publisher,
    queuePriorities: query.priority,
    ratingMax: query.ratingMax,
    ratingMin: query.ratingMin,
    readingStatuses: query.status,
    search: query.q === "" ? undefined : query.q,
    tagIds: query.tag,
    userId,
    yearMax: query.yearMax,
    yearMin: query.yearMin,
  });
}

const summaryRowSelect = {
  id: true,
  ownershipStatus: true,
  partNumber: true,
  series: {
    select: {
      books: {
        select: { partNumber: true, readingStatus: true },
        where: SOFT_DELETE_SCOPE.active,
      },
    },
  },
  seriesId: true,
} satisfies Prisma.BookSelect;

export type ReadingQueueSummaryRow = Prisma.BookGetPayload<{ select: typeof summaryRowSelect }>;

const volumeRowSelect = {
  formats: true,
  id: true,
  pagesCount: true,
  pagesCountUnavailable: true,
  readingProgress: { select: { currentPage: true } },
  readingStatus: true,
} satisfies Prisma.BookSelect;

export type ReadingQueueVolumeRow = Prisma.BookGetPayload<{ select: typeof volumeRowSelect }>;

const PaceAggregateRowSchema = z.object({
  activeDaysInPeriod: z.number().int().nonnegative(),
  firstEventDate: z.date().nullable(),
  lastEventDate: z.date().nullable(),
  pagesReadInPeriod: z.number().int().nonnegative(),
});

export type ReadingQueuePaceRow = z.infer<typeof PaceAggregateRowSchema>;

const queueSlotSelect = {
  queueGeneration: true,
  queuePosition: true,
  readingStatus: true,
} satisfies Prisma.BookSelect;

export type ReadingQueueSlotRow = Prisma.BookGetPayload<{ select: typeof queueSlotSelect }>;

@Injectable()
export class ReadingQueueRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireUserQueueLock(
    userId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await acquireUserQueueLock(userId, client);
  }

  async clearPosition(
    userId: string,
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    const [cleared] = await client.book.updateManyAndReturn({
      data: {
        queueGeneration: { increment: 1 },
        queuePosition: null,
        queuePriority: null,
        queuePriorityReason: null,
        queuePriorityReasonCustomText: null,
        queuePriorityTargetDate: null,
      },
      select: { queueGeneration: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
    return cleared?.queueGeneration ?? null;
  }

  count(userId: string, client: Prisma.TransactionClient = this.prisma): Promise<number> {
    return client.book.count({
      where: { ...SOFT_DELETE_SCOPE.active, queuePosition: { not: null }, userId },
    });
  }

  async findQueuedBookIds(
    userId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<string[]> {
    const rows = await client.book.findMany({
      select: { id: true },
      where: { ...SOFT_DELETE_SCOPE.active, queuePosition: { not: null }, userId },
    });
    return rows.map((row) => row.id);
  }

  async findQueuePosition(
    userId: string,
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    const book = await client.book.findFirst({
      select: { queuePosition: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
    return book?.queuePosition ?? null;
  }

  findQueueSlot(
    { bookId, userId }: { bookId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<ReadingQueueSlotRow>> {
    return client.book.findFirst({
      select: queueSlotSelect,
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
  }

  listQueue(userId: string, query?: ReadingQueueQuery): Promise<BookWithRelations[]> {
    return this.prisma.book.findMany({
      include: withRelations(userId),
      orderBy: [{ queuePosition: "asc" }, { id: "asc" }],
      where: buildQueueWhere({ query, userId }),
    });
  }

  async loadPaceAggregate(
    userId: string,
    since: Date,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingQueuePaceRow> {
    const rows = await client.$queryRaw`
      SELECT
        COALESCE(SUM(e.pages_read) FILTER (WHERE e.date >= ${since}::date), 0)::int AS "pagesReadInPeriod",
        COUNT(DISTINCT e.date) FILTER (WHERE e.date >= ${since}::date)::int         AS "activeDaysInPeriod",
        MIN(e.date)                                                           AS "firstEventDate",
        MAX(e.date)                                                           AS "lastEventDate"
      FROM book_reading_progress_events e
      JOIN books b ON b.id = e.book_id
      WHERE b.user_id = ${userId}::uuid
        AND b.deleted_at IS NULL
    `;
    const [row] = z.array(PaceAggregateRowSchema).parse(rows);
    return (
      row ?? {
        activeDaysInPeriod: 0,
        firstEventDate: null,
        lastEventDate: null,
        pagesReadInPeriod: 0,
      }
    );
  }

  loadSummaryRows(
    userId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingQueueSummaryRow[]> {
    return client.book.findMany({
      select: summaryRowSelect,
      where: { ...SOFT_DELETE_SCOPE.active, queuePosition: { not: null }, userId },
    });
  }

  loadVolumeRows(
    userId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingQueueVolumeRow[]> {
    return client.book.findMany({
      select: volumeRowSelect,
      where: { ...SOFT_DELETE_SCOPE.active, queuePosition: { not: null }, userId },
    });
  }

  async setPosition(
    userId: string,
    bookId: string,
    position: number,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.book.updateMany({
      data: { queueGeneration: { increment: 1 }, queuePosition: position },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
  }

  async shiftDownFrom(
    userId: string,
    fromPosition: number,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.book.updateMany({
      data: { queuePosition: { increment: 1 } },
      where: { ...SOFT_DELETE_SCOPE.active, queuePosition: { gte: fromPosition }, userId },
    });
  }

  async shiftUpAfter(
    userId: string,
    position: number,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.book.updateMany({
      data: { queuePosition: { decrement: 1 } },
      where: { ...SOFT_DELETE_SCOPE.active, queuePosition: { gt: position }, userId },
    });
  }
}
