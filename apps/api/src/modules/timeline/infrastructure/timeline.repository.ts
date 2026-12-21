import type { Nullable, ReadingStatus, TimelineReadingPosition } from "@app/shared";

import { pickAvailablePaletteColor, ReadingStatusSchema } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { TrashStamp } from "../../../core/trash-retention.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { TimelineLineState } from "../domain/timeline-line-projection.js";

import { acquireAdvisoryLock, ADVISORY_LOCK_CLASS } from "../../../core/database/advisory-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { isTrashed, SOFT_DELETE_SCOPE, type Trashed } from "../../../core/database/soft-delete.js";
import { NO_REVEAL } from "../domain/event-visibility.js";
import { TIMELINE_POSITION_STEP } from "../domain/sparse-position.js";
import { DEFAULT_TIMELINE_NAME } from "../domain/timeline-fields.js";
import { hiddenEventWhere } from "./timeline-event-visibility.js";

const trashedTimelineSelect = {
  _count: { select: { events: true } },
  book: { select: { title: true } },
  deletedAt: true,
  id: true,
  name: true,
  purgeAt: true,
} satisfies Prisma.BookTimelineSelect;

export type TrashedTimelineRow = Trashed<TrashedTimelineSelection>;

type TrashedTimelineSelection = Prisma.BookTimelineGetPayload<{
  select: typeof trashedTimelineSelect;
}>;

const timelineWithCountArgs = {
  include: { _count: { select: { events: true } } },
} satisfies Prisma.BookTimelineDefaultArgs;

const timelineLineOrder: Prisma.BookTimelineOrderByWithRelationInput[] = [
  { position: "asc" },
  { createdAt: "asc" },
  { id: "asc" },
];

export type BookReadingContext = {
  currentPage: Nullable<number>;
  pagesCount: Nullable<number>;
  readingStatus: ReadingStatus;
};

export type CreateTimelineData = {
  bookId: string;
  colorKey: string;
  description: Nullable<string>;
  isDefault: boolean;
  name: string;
  position: number;
};

export type TimelineRow = Prisma.BookTimelineGetPayload<Record<string, never>>;

export type TimelineWithCount = Prisma.BookTimelineGetPayload<typeof timelineWithCountArgs>;

export type UpdateTimelineFields = {
  colorKey?: string;
  description?: Nullable<string>;
  name?: string;
};

@Injectable()
export class TimelineRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireBookLock(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await acquireAdvisoryLock({ classId: ADVISORY_LOCK_CLASS.timeline, key: bookId }, client);
  }

  countTimelines(bookId: string, client: Prisma.TransactionClient = this.prisma): Promise<number> {
    return client.bookTimeline.count({ where: { ...SOFT_DELETE_SCOPE.active, bookId } });
  }

  countTrashed({ userId }: { userId: string }): Promise<number> {
    return this.prisma.bookTimeline.count({
      where: { ...SOFT_DELETE_SCOPE.trashed, book: { ...SOFT_DELETE_SCOPE.active, userId } },
    });
  }

  create(
    data: CreateTimelineData,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<TimelineRow> {
    return client.bookTimeline.create({ data });
  }

  async ensureDefault(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    const count = await client.bookTimeline.count({
      where: { ...SOFT_DELETE_SCOPE.active, bookId },
    });
    if (count > 0) {
      return;
    }
    await client.bookTimeline.create({
      data: {
        bookId,
        colorKey: pickAvailablePaletteColor([]),
        description: null,
        isDefault: true,
        name: DEFAULT_TIMELINE_NAME,
        position: TIMELINE_POSITION_STEP,
      },
    });
  }

  async findBookContext(
    { bookId, userId }: { bookId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<BookReadingContext>> {
    const book = await client.book.findFirst({
      select: {
        pagesCount: true,
        readingProgress: { select: { currentPage: true } },
        readingStatus: true,
      },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
    if (book === null) {
      return null;
    }
    return {
      currentPage: book.readingProgress?.currentPage ?? null,
      pagesCount: book.pagesCount,
      readingStatus: ReadingStatusSchema.parse(book.readingStatus),
    };
  }

  findDefaultTimeline(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<TimelineRow>> {
    return client.bookTimeline.findFirst({
      where: { ...SOFT_DELETE_SCOPE.active, bookId, isDefault: true },
    });
  }

  findDeletionState({
    timelineId,
    userId,
  }: {
    timelineId: string;
    userId: string;
  }): Promise<Nullable<{ book: { deletedAt: Nullable<Date> }; deletedAt: Nullable<Date> }>> {
    return this.prisma.bookTimeline.findFirst({
      select: { book: { select: { deletedAt: true } }, deletedAt: true },
      where: { book: { userId }, id: timelineId },
    });
  }

  findForPurge({
    timelineId,
    userId,
  }: {
    timelineId: string;
    userId: string;
  }): Promise<Nullable<{ deletedAt: Nullable<Date> }>> {
    return this.prisma.bookTimeline.findFirst({
      select: { deletedAt: true },
      where: { book: { userId }, id: timelineId },
    });
  }

  findOwnedTimeline(
    { timelineId, userId }: { timelineId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<TimelineRow>> {
    return client.bookTimeline.findFirst({
      where: {
        ...SOFT_DELETE_SCOPE.active,
        book: { ...SOFT_DELETE_SCOPE.active, userId },
        id: timelineId,
      },
    });
  }

  async findPurgeCandidates({
    limit,
    now,
  }: {
    limit: number;
    now: Date;
  }): Promise<{ id: string; userId: string }[]> {
    const rows = await this.prisma.bookTimeline.findMany({
      orderBy: { purgeAt: "asc" },
      select: { book: { select: { userId: true } }, id: true },
      take: limit,
      where: SOFT_DELETE_SCOPE.overdue(now),
    });
    return rows.map((row) => ({ id: row.id, userId: row.book.userId }));
  }

  findTimelineInBook(
    { bookId, timelineId }: { bookId: string; timelineId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<TimelineRow>> {
    return client.bookTimeline.findFirst({
      where: { ...SOFT_DELETE_SCOPE.active, bookId, id: timelineId },
    });
  }

  async hardDeleteIfTrashed({
    now,
    timelineId,
    userId,
  }: {
    now: Date;
    timelineId: string;
    userId: string;
  }): Promise<number> {
    const purged = await this.prisma.bookTimeline.deleteMany({
      where: { ...SOFT_DELETE_SCOPE.overdue(now), book: { userId }, id: timelineId },
    });
    return purged.count;
  }

  async listActiveColorKeys(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<string[]> {
    const rows = await client.bookTimeline.findMany({
      select: { colorKey: true },
      where: { ...SOFT_DELETE_SCOPE.active, bookId },
    });
    return rows.map((row) => row.colorKey);
  }

  async listLineStates({
    bookId,
    reader,
  }: {
    bookId: string;
    reader: TimelineReadingPosition;
  }): Promise<TimelineLineState[]> {
    const lines = await this.prisma.bookTimeline.findMany({
      select: {
        _count: {
          select: { events: { where: hiddenEventWhere({ reader, reveal: NO_REVEAL }) } },
        },
        createdAt: true,
        id: true,
        position: true,
      },
      where: { ...SOFT_DELETE_SCOPE.active, bookId },
    });
    return lines.map((line) => ({
      createdAt: line.createdAt,
      hasHiddenEvents: line._count.events > 0,
      id: line.id,
      position: line.position,
    }));
  }

  listPositions(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<{ id: string; position: number }[]> {
    return client.bookTimeline.findMany({
      orderBy: timelineLineOrder,
      select: { id: true, position: true },
      where: { ...SOFT_DELETE_SCOPE.active, bookId },
    });
  }

  async listTrashed({
    skip,
    take,
    userId,
  }: {
    skip: number;
    take: number;
    userId: string;
  }): Promise<TrashedTimelineRow[]> {
    const rows = await this.prisma.bookTimeline.findMany({
      orderBy: [{ deletedAt: "desc" }, { id: "asc" }],
      select: trashedTimelineSelect,
      skip,
      take,
      where: {
        ...SOFT_DELETE_SCOPE.trashed,
        book: { ...SOFT_DELETE_SCOPE.active, userId },
      },
    });
    return rows.filter(isTrashed);
  }

  listWithCounts(bookId: string): Promise<TimelineWithCount[]> {
    return this.prisma.bookTimeline.findMany({
      orderBy: timelineLineOrder,
      where: { ...SOFT_DELETE_SCOPE.active, bookId },
      ...timelineWithCountArgs,
    });
  }

  async maxPosition(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<number>> {
    const aggregate = await client.bookTimeline.aggregate({
      _max: { position: true },
      where: { ...SOFT_DELETE_SCOPE.active, bookId },
    });
    return aggregate._max.position;
  }

  async rebalancePositions(
    bookId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRaw`
      WITH ordered AS (
        SELECT id, row_number() OVER (ORDER BY position, created_at, id) AS rn
        FROM book_timelines
        WHERE book_id = ${bookId}::uuid AND deleted_at IS NULL
      )
      UPDATE book_timelines target
      SET position = (ordered.rn * ${TIMELINE_POSITION_STEP})::int
      FROM ordered
      WHERE target.id = ordered.id
    `;
  }

  async restore({
    expectedDeletedAt,
    timelineId,
    userId,
  }: {
    expectedDeletedAt?: Date;
    timelineId: string;
    userId: string;
  }): Promise<number> {
    const restored = await this.prisma.bookTimeline.updateMany({
      data: SOFT_DELETE_SCOPE.restored,
      where: {
        ...SOFT_DELETE_SCOPE.trashedGeneration(expectedDeletedAt),
        book: { ...SOFT_DELETE_SCOPE.active, userId },
        id: timelineId,
      },
    });
    return restored.count;
  }

  async setDefault(
    { bookId, timelineId }: { bookId: string; timelineId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.bookTimeline.updateMany({
      data: { isDefault: false },
      where: { ...SOFT_DELETE_SCOPE.active, bookId, isDefault: true },
    });
    await client.bookTimeline.update({
      data: { isDefault: true },
      where: { id: timelineId },
    });
  }

  async setPosition(
    { position, timelineId }: { position: number; timelineId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.bookTimeline.update({ data: { position }, where: { id: timelineId } });
  }

  async softDelete(
    { stamp, timelineId, userId }: { stamp: TrashStamp; timelineId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const deleted = await client.bookTimeline.updateMany({
      data: stamp,
      where: { ...SOFT_DELETE_SCOPE.active, book: { userId }, id: timelineId },
    });
    return deleted.count;
  }

  update(
    { fields, timelineId }: { fields: UpdateTimelineFields; timelineId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<TimelineRow> {
    return client.bookTimeline.update({ data: fields, where: { id: timelineId } });
  }
}
