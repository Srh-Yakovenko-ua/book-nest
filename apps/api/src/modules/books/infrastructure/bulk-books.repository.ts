import type { Nullable, OwnershipStatus, QueuePriority, ReadingStatus } from "@app/shared";

import { OwnershipStatusSchema, ReadingStatusSchema } from "@app/shared";
import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type { TrashStamp } from "../../../core/trash-retention.js";
import type { Prisma } from "../../../generated/prisma/client.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { acquireUserQueueLock } from "../../../core/database/queue-lock.js";
import { runInClient } from "../../../core/database/run-in-client.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { BookOrderItemsRepository } from "../../delivery/index.js";
import { ListMembershipRepository } from "./list-membership.repository.js";
import { resequenceQueue } from "./queue-invariant.js";

export type LockedOwnershipSnapshot = {
  hasActiveLoan: boolean;
  hasActiveOrderItem: boolean;
  hasPurchaseInfo: boolean;
  id: string;
  ownershipStatus: OwnershipStatus;
};

export type PagesCountSnapshot = {
  currentPage: Nullable<number>;
  id: string;
  updatedAt: Date;
};

export type QueueCandidate = {
  id: string;
  queuePosition: Nullable<number>;
  readingStatus: ReadingStatus;
};

const LockedBookRowsSchema = z.array(z.object({ id: z.uuid() }));

@Injectable()
export class BulkBooksRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membershipRepository: ListMembershipRepository,
    private readonly bookOrderItemsRepository: BookOrderItemsRepository,
  ) {}

  addTags(
    {
      bookIds,
      tagIds,
      userId,
    }: {
      bookIds: string[];
      tagIds: string[];
      userId: string;
    },
    client?: Prisma.TransactionClient,
  ): Promise<number> {
    return runInClient({ client, prisma: this.prisma }, async (tx) => {
      const ownedBooks = await tx.book.findMany({
        select: { id: true },
        where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
      });
      if (ownedBooks.length === 0) {
        return 0;
      }
      const insertedLinks = await tx.bookTag.createManyAndReturn({
        data: ownedBooks.flatMap((book) => tagIds.map((tagId) => ({ bookId: book.id, tagId }))),
        select: { bookId: true },
        skipDuplicates: true,
      });
      return new Set(insertedLinks.map((link) => link.bookId)).size;
    });
  }

  addToLists(
    {
      bookIds,
      listIds,
      now,
      userId,
    }: {
      bookIds: string[];
      listIds: string[];
      now: Date;
      userId: string;
    },
    client?: Prisma.TransactionClient,
  ): Promise<number> {
    return runInClient({ client, prisma: this.prisma }, async (tx) => {
      const ownedBooks = await tx.book.findMany({
        select: { id: true },
        where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
      });
      if (ownedBooks.length === 0) {
        return 0;
      }

      const ownedIds = new Set(ownedBooks.map((book) => book.id));
      const orderedOwnedIds = [...new Set(bookIds)].filter((bookId) => ownedIds.has(bookId));

      const sortedListIds = [...new Set(listIds)].sort();
      for (const listId of sortedListIds) {
        await this.membershipRepository.acquireListLock(tx, { listId });
      }
      const affectedBookIds = new Set<string>();
      for (const listId of sortedListIds) {
        const appendedBookIds = await this.membershipRepository.appendMany(tx, {
          bookIds: orderedOwnedIds,
          listId,
        });
        if (appendedBookIds.length > 0) {
          await this.membershipRepository.touchList(tx, { listId, now, userId });
        }
        for (const bookId of appendedBookIds) {
          affectedBookIds.add(bookId);
        }
      }

      return affectedBookIds.size;
    });
  }

  async appendToReadingQueue(
    {
      bookIds,
      queuePriority,
      userId,
    }: {
      bookIds: string[];
      queuePriority: QueuePriority;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<number> {
    if (bookIds.length === 0) {
      return 0;
    }

    const aggregate = await client.book.aggregate({
      _max: { queuePosition: true },
      where: { ...SOFT_DELETE_SCOPE.active, userId },
    });
    const basePosition = aggregate._max.queuePosition ?? 0;

    let appended = 0;
    for (const bookId of bookIds) {
      const updated = await client.book.updateMany({
        data: { queuePosition: basePosition + appended + 1, queuePriority },
        where: { ...SOFT_DELETE_SCOPE.active, id: bookId, queuePosition: null, userId },
      });
      appended += updated.count;
    }

    return appended;
  }

  async findOwnedIds({
    bookIds,
    userId,
  }: {
    bookIds: string[];
    userId: string;
  }): Promise<string[]> {
    const ownedBooks = await this.prisma.book.findMany({
      select: { id: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
    const ownedIds = new Set(ownedBooks.map((book) => book.id));
    return [...new Set(bookIds)].filter((id) => ownedIds.has(id));
  }

  async findPagesCountSnapshots(
    {
      bookIds,
      userId,
    }: {
      bookIds: string[];
      userId: string;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<PagesCountSnapshot[]> {
    const books = await client.book.findMany({
      select: { id: true, readingProgress: { select: { currentPage: true } }, updatedAt: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
    return books.map((book) => ({
      currentPage: book.readingProgress?.currentPage ?? null,
      id: book.id,
      updatedAt: book.updatedAt,
    }));
  }

  async findQueueCandidates(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<QueueCandidate[]> {
    const books = await client.book.findMany({
      select: { id: true, queuePosition: true, readingStatus: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
    return books.map((book) => ({
      id: book.id,
      queuePosition: book.queuePosition,
      readingStatus: ReadingStatusSchema.parse(book.readingStatus),
    }));
  }

  async lockOwnershipSnapshots(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<LockedOwnershipSnapshot[]> {
    if (bookIds.length === 0) {
      return [];
    }

    const lockedRows = await client.$queryRaw`
      SELECT book.id::text AS "id"
      FROM books book
      WHERE book.id = ANY(${bookIds}::uuid[])
        AND book.user_id = ${userId}::uuid
        AND book.deleted_at IS NULL
      ORDER BY book.id
      FOR UPDATE
    `;
    const lockedIds = LockedBookRowsSchema.parse(lockedRows).map((row) => row.id);
    if (lockedIds.length === 0) {
      return [];
    }

    const books = await client.book.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        loans: { select: { id: true }, take: 1, where: { status: "active" } },
        ownershipStatus: true,
        purchaseInfo: { select: { id: true } },
      },
      where: { id: { in: lockedIds } },
    });
    const activeOrderBookIds = new Set(
      await this.bookOrderItemsRepository.findActiveBookIds({ bookIds: lockedIds, userId }, client),
    );

    return books.map((book) => ({
      hasActiveLoan: book.loans.length > 0,
      hasActiveOrderItem: activeOrderBookIds.has(book.id),
      hasPurchaseInfo: book.purchaseInfo !== null,
      id: book.id,
      ownershipStatus: OwnershipStatusSchema.parse(book.ownershipStatus),
    }));
  }

  async markPagesCountUnavailable(
    {
      bookId,
      expectedUpdatedAt,
      userId,
    }: {
      bookId: string;
      expectedUpdatedAt: Date;
      userId: string;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const updated = await client.book.updateMany({
      data: { pagesCountUnavailable: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, updatedAt: expectedUpdatedAt, userId },
    });
    return updated.count;
  }

  async setFavorite({
    bookIds,
    isFavorite,
    now,
    userId,
  }: {
    bookIds: string[];
    isFavorite: boolean;
    now: Date;
    userId: string;
  }): Promise<number> {
    const updated = await this.prisma.book.updateMany({
      data: { favoriteAddedAt: isFavorite ? now : null, isFavorite },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, isFavorite: !isFavorite, userId },
    });
    return updated.count;
  }

  async setPagesCount(
    {
      bookId,
      expectedUpdatedAt,
      pagesCount,
      userId,
    }: {
      bookId: string;
      expectedUpdatedAt: Date;
      pagesCount: number;
      userId: string;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const updated = await client.book.updateMany({
      data: { pagesCount, pagesCountUnavailable: false },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, updatedAt: expectedUpdatedAt, userId },
    });
    return updated.count;
  }

  softDelete(
    {
      bookIds,
      stamp,
      userId,
    }: {
      bookIds: string[];
      stamp: TrashStamp;
      userId: string;
    },
    client?: Prisma.TransactionClient,
  ): Promise<string[]> {
    return runInClient({ client, prisma: this.prisma }, async (tx) => {
      const owned = await tx.book.findMany({
        select: { id: true },
        where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
      });
      if (owned.length === 0) {
        return [];
      }
      const ownedIds = owned.map((book) => book.id);
      await acquireUserQueueLock(userId, tx);
      await tx.book.updateMany({
        data: {
          ...stamp,
          queuePosition: null,
          queuePriority: null,
          queuePriorityReason: null,
          queuePriorityReasonCustomText: null,
          queuePriorityTargetDate: null,
        },
        where: { ...SOFT_DELETE_SCOPE.active, id: { in: ownedIds }, userId },
      });
      await resequenceQueue(tx, userId);
      return ownedIds;
    });
  }
}
