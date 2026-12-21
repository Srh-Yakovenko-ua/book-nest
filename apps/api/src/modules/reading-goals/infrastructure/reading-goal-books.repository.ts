import type { Nullable } from "@app/shared";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type { ReadingGoalBookModel } from "../../../generated/prisma/models.js";

import { acquireAdvisoryLock, ADVISORY_LOCK_CLASS } from "../../../core/database/advisory-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { readerDaySql } from "../../../core/database/reader-day-sql.js";
import { Prisma } from "../../../generated/prisma/client.js";

const GOAL_CREATED_AT_SQL = Prisma.sql`goal.created_at`;

const SnapshotEntryRowSchema = z.object({
  archivedAt: z.date().nullable(),
  createdAt: z.date(),
  deadline: z.date(),
  goalId: z.uuid(),
  qualifiedFinishedAt: z.date().nullable(),
  targetCount: z.number().int(),
});

export type ReadingGoalSnapshotBookInput = {
  bookId: string;
  position: number;
};

export type SnapshotBooksScope = {
  goalId: Nullable<string>;
  listId: Nullable<string>;
};

const snapshotBookArgs = {
  include: {
    book: {
      select: {
        authors: {
          orderBy: { position: "asc" },
          select: { author: { select: { id: true, name: true } } },
        },
        coverMedia: true,
        ownershipStatus: true,
        pagesCount: true,
        readingProgress: { select: { currentPage: true, finishedAt: true, startedAt: true } },
        readingStatus: true,
        title: true,
      },
    },
  },
} satisfies Prisma.ReadingGoalBookDefaultArgs;

export type ReadingGoalSnapshotBookRow = Prisma.ReadingGoalBookGetPayload<typeof snapshotBookArgs>;

const SnapshotEntryWithProgressRowSchema = SnapshotEntryRowSchema.extend({
  bookId: z.uuid(),
  finishedAt: z.date().nullable(),
  latestFinishedAt: z.date().nullable(),
  qualifiedReadingCycleId: z.uuid().nullable(),
  readingCycleId: z.uuid().nullable(),
});

export type ReadingGoalSnapshotEntryRow = z.infer<typeof SnapshotEntryRowSchema>;

export type ReadingGoalSnapshotEntryWithProgressRow = z.infer<
  typeof SnapshotEntryWithProgressRowSchema
>;

const SnapshotProgressRowSchema = z.object({
  bookId: z.uuid(),
  finishedAt: z.date().nullable(),
  qualifiedFinishedAt: z.date().nullable(),
  qualifiedReadingCycleId: z.uuid().nullable(),
  readingCycleId: z.uuid().nullable(),
});

export type ReadingGoalSnapshotProgressRow = z.infer<typeof SnapshotProgressRowSchema>;

const ListBookEarliestFinishRowSchema = z.object({
  bookId: z.uuid(),
  finishedAt: z.date().nullable(),
});

export type ReadingGoalListBookEarliestFinishRow = z.infer<typeof ListBookEarliestFinishRowSchema>;

export type ReadingGoalSnapshotQualificationRow = {
  bookId: string;
  goalId: string;
  qualifiedFinishedAt: Nullable<Date>;
};

type ListBookEarliestFinishQuery = {
  listId: string;
  now: Date;
  timeZone: string;
  userId: string;
};

type UpdateQualifiedFinishedAtInput = {
  bookId: string;
  goalId: string;
  previousQualifiedFinishedAt: Nullable<Date>;
  qualifiedFinishedAt: Nullable<Date>;
  qualifiedReadingCycleId: Nullable<string>;
};

@Injectable()
export class ReadingGoalBooksRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireQualificationLock(
    { userId }: { userId: string },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await acquireAdvisoryLock({ classId: ADVISORY_LOCK_CLASS.readingGoals, key: userId }, client);
  }

  async acquireSnapshotBooksLock(
    { goalId, listId }: SnapshotBooksScope,
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await client.$executeRaw`
      SELECT book.id
      FROM books book
      WHERE book.id IN (
        SELECT goal_book.book_id
        FROM reading_goal_books goal_book
        WHERE goal_book.goal_id = ${goalId}::uuid
        UNION
        SELECT item.book_id
        FROM book_list_items item
        WHERE item.list_id = ${listId}::uuid
      )
      ORDER BY book.id
      FOR KEY SHARE
    `;
  }

  countByGoal(
    { goalId }: { goalId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.readingGoalBook.count({ where: { goalId } });
  }

  createMany(
    { goalId, rows }: { goalId: string; rows: ReadingGoalSnapshotBookInput[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.readingGoalBook
      .createMany({ data: rows.map((row) => ({ ...row, goalId })) })
      .then((result) => result.count);
  }

  findByGoal(
    { goalId }: { goalId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingGoalBookModel[]> {
    return client.readingGoalBook.findMany({
      orderBy: [{ qualifiedFinishedAt: { nulls: "last", sort: "asc" } }, { bookId: "asc" }],
      where: { goalId },
    });
  }

  async findEarliestListBookFinishes(
    { listId, now, timeZone, userId }: ListBookEarliestFinishQuery,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingGoalListBookEarliestFinishRow[]> {
    const readerTodaySql = readerDaySql({ instant: Prisma.sql`${now}::timestamptz`, timeZone });
    const rows = await client.$queryRaw`
      SELECT
        list_item.book_id AS "bookId",
        qualifying_cycle.finished_at AS "finishedAt"
      FROM book_list_items list_item
      JOIN books book ON book.id = list_item.book_id
      LEFT JOIN LATERAL (
        SELECT cycle.id, cycle.finished_at
        FROM book_reading_cycles cycle
        WHERE cycle.book_id = list_item.book_id
          AND cycle.user_id = ${userId}::uuid
          AND cycle.state = 'finished'
          AND cycle.finished_at IS NOT NULL
          AND book.deleted_at IS NULL
          AND cycle.finished_at >= ${readerTodaySql}
        ORDER BY cycle.finished_at ASC, cycle.id ASC
        LIMIT 1
      ) qualifying_cycle ON TRUE
      WHERE list_item.list_id = ${listId}::uuid
        AND book.user_id = ${userId}::uuid
        AND book.deleted_at IS NULL
      ORDER BY list_item.position ASC, list_item.book_id ASC
    `;
    return z.array(ListBookEarliestFinishRowSchema).parse(rows);
  }

  async findSnapshotBookIdsForBook(
    { bookId, userId }: { bookId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingGoalSnapshotEntryRow[]> {
    const rows = await client.$queryRaw`
      SELECT
        goal_book.goal_id AS "goalId",
        goal_book.qualified_finished_at AS "qualifiedFinishedAt",
        goal.archived_at AS "archivedAt",
        goal.created_at AS "createdAt",
        goal.deadline AS "deadline",
        goal.target_count AS "targetCount"
      FROM reading_goal_books goal_book
      JOIN reading_goals goal ON goal.id = goal_book.goal_id
      WHERE goal_book.book_id = ${bookId}::uuid
        AND goal.user_id = ${userId}::uuid
      ORDER BY goal.created_at, goal.id
    `;
    return z.array(SnapshotEntryRowSchema).parse(rows);
  }

  findSnapshotBooks(
    { goalId }: { goalId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingGoalSnapshotBookRow[]> {
    return client.readingGoalBook.findMany({
      orderBy: [{ position: "asc" }, { bookId: "asc" }],
      where: { goalId },
      ...snapshotBookArgs,
    });
  }

  async findSnapshotEntriesForBooks(
    { bookIds, timeZone, userId }: { bookIds: string[]; timeZone: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingGoalSnapshotEntryWithProgressRow[]> {
    const rows = await client.$queryRaw`
      SELECT
        goal_book.book_id AS "bookId",
        goal_book.goal_id AS "goalId",
        goal_book.qualified_finished_at AS "qualifiedFinishedAt",
        goal_book.qualified_reading_cycle_id AS "qualifiedReadingCycleId",
        goal.archived_at AS "archivedAt",
        goal.created_at AS "createdAt",
        goal.deadline AS "deadline",
        goal.target_count AS "targetCount",
        qualifying_cycle.finished_at AS "finishedAt",
        qualifying_cycle.id AS "readingCycleId",
        any_cycle.finished_at AS "latestFinishedAt"
      FROM reading_goal_books goal_book
      JOIN reading_goals goal ON goal.id = goal_book.goal_id
      JOIN books book ON book.id = goal_book.book_id
      LEFT JOIN LATERAL (
        SELECT cycle.id, cycle.finished_at
        FROM book_reading_cycles cycle
        WHERE cycle.book_id = goal_book.book_id
          AND cycle.user_id = goal.user_id
          AND cycle.state = 'finished'
          AND cycle.finished_at IS NOT NULL
          AND book.deleted_at IS NULL
          AND cycle.finished_at >= ${readerDaySql({ instant: GOAL_CREATED_AT_SQL, timeZone })}
          AND cycle.finished_at <= goal.deadline
        ORDER BY cycle.finished_at ASC, cycle.id ASC
        LIMIT 1
      ) qualifying_cycle ON TRUE
      LEFT JOIN LATERAL (
        SELECT cycle.finished_at
        FROM book_reading_cycles cycle
        WHERE cycle.book_id = goal_book.book_id
          AND cycle.user_id = goal.user_id
          AND cycle.state = 'finished'
          AND cycle.finished_at IS NOT NULL
          AND book.deleted_at IS NULL
        ORDER BY cycle.finished_at DESC, cycle.id DESC
        LIMIT 1
      ) any_cycle ON TRUE
      WHERE goal_book.book_id = ANY(${bookIds}::uuid[])
        AND goal.user_id = ${userId}::uuid
        AND goal.archived_at IS NULL
      ORDER BY goal.created_at, goal.id, goal_book.book_id
    `;
    return z.array(SnapshotEntryWithProgressRowSchema).parse(rows);
  }

  async findSnapshotProgress(
    { goalId, timeZone }: { goalId: string; timeZone: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingGoalSnapshotProgressRow[]> {
    const rows = await client.$queryRaw`
      SELECT
        goal_book.book_id AS "bookId",
        goal_book.qualified_finished_at AS "qualifiedFinishedAt",
        goal_book.qualified_reading_cycle_id AS "qualifiedReadingCycleId",
        qualifying_cycle.finished_at AS "finishedAt",
        qualifying_cycle.id AS "readingCycleId"
      FROM reading_goal_books goal_book
      JOIN reading_goals goal ON goal.id = goal_book.goal_id
      JOIN books book ON book.id = goal_book.book_id
      LEFT JOIN LATERAL (
        SELECT cycle.id, cycle.finished_at
        FROM book_reading_cycles cycle
        WHERE cycle.book_id = goal_book.book_id
          AND cycle.user_id = goal.user_id
          AND cycle.state = 'finished'
          AND cycle.finished_at IS NOT NULL
          AND book.deleted_at IS NULL
          AND cycle.finished_at >= ${readerDaySql({ instant: GOAL_CREATED_AT_SQL, timeZone })}
          AND cycle.finished_at <= goal.deadline
        ORDER BY cycle.finished_at ASC, cycle.id ASC
        LIMIT 1
      ) qualifying_cycle ON TRUE
      WHERE goal_book.goal_id = ${goalId}::uuid
      ORDER BY goal_book.position ASC, goal_book.book_id ASC
    `;
    return z.array(SnapshotProgressRowSchema).parse(rows);
  }

  findSnapshotQualifications(
    { goalIds }: { goalIds: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReadingGoalSnapshotQualificationRow[]> {
    if (goalIds.length === 0) {
      return Promise.resolve([]);
    }
    return client.readingGoalBook.findMany({
      orderBy: [{ goalId: "asc" }, { position: "asc" }, { bookId: "asc" }],
      select: { bookId: true, goalId: true, qualifiedFinishedAt: true },
      where: { goalId: { in: goalIds } },
    });
  }

  updateQualifiedFinishedAt(
    {
      bookId,
      goalId,
      previousQualifiedFinishedAt,
      qualifiedFinishedAt,
      qualifiedReadingCycleId,
    }: UpdateQualifiedFinishedAtInput,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.readingGoalBook
      .updateMany({
        data: { qualifiedFinishedAt, qualifiedReadingCycleId },
        where: {
          bookId,
          goalId,
          qualifiedFinishedAt: previousQualifiedFinishedAt === null ? null : { not: null },
        },
      })
      .then((result) => result.count);
  }
}
