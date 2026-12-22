import type { Nullable, OwnershipStatus, QueuePriority, ReadingStatus } from "@app/shared";

import { LoanStatusSchema, OwnershipStatusSchema, ReadingStatusSchema } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { TrashStamp } from "../../../core/trash-retention.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { BookDeletionSnapshot, TrashedBookStamp } from "../domain/book-deletion.js";

import { lockActiveOwnedBooks } from "../../../core/database/active-book-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { runInClient } from "../../../core/database/run-in-client.js";
import { isTrashed, SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { NotFoundError } from "../../../core/exceptions/errors.js";
import { BookOrderItemsRepository } from "../../delivery/index.js";
import { ListMembershipRepository } from "./list-membership.repository.js";
import { resequenceQueue } from "./queue-invariant.js";

const LIST_NOT_FOUND_MESSAGE = "List not found";

export type BulkBookChange = {
  activeBookIds: string[];
  changedBookIds: string[];
};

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

type BookTagLink = {
  bookId: string;
  tagId: string;
};

@Injectable()
export class BulkBooksRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membershipRepository: ListMembershipRepository,
    private readonly bookOrderItemsRepository: BookOrderItemsRepository,
  ) {}

  async addTagLinks(
    links: BookTagLink[],
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<string[]> {
    const insertedLinks = await client.bookTag.createManyAndReturn({
      data: links,
      select: { bookId: true },
      skipDuplicates: true,
    });
    return [...new Set(insertedLinks.map((link) => link.bookId))];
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
  ): Promise<BulkBookChange> {
    return runInClient({ client, prisma: this.prisma }, async (tx) => {
      const ownedBooks = await tx.book.findMany({
        select: { id: true },
        where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
      });
      if (ownedBooks.length === 0) {
        return { activeBookIds: [], changedBookIds: [] };
      }

      const ownedIds = new Set(ownedBooks.map((book) => book.id));
      const orderedOwnedIds = [...new Set(bookIds)].filter((bookId) => ownedIds.has(bookId));

      const sortedListIds = await this.membershipRepository.lockOwnedActiveLists(tx, {
        listIds,
        userId,
      });
      if (sortedListIds.length !== new Set(listIds).size) {
        throw new NotFoundError(LIST_NOT_FOUND_MESSAGE);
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

      return { activeBookIds: orderedOwnedIds, changedBookIds: [...affectedBookIds] };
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
  ): Promise<string[]> {
    if (bookIds.length === 0) {
      return [];
    }

    const aggregate = await client.book.aggregate({
      _max: { queuePosition: true },
      where: { ...SOFT_DELETE_SCOPE.active, userId },
    });
    const basePosition = aggregate._max.queuePosition ?? 0;

    const appendedBookIds: string[] = [];
    for (const bookId of bookIds) {
      const updated = await client.book.updateMany({
        data: {
          queueGeneration: { increment: 1 },
          queuePosition: basePosition + appendedBookIds.length + 1,
          queuePriority,
        },
        where: { ...SOFT_DELETE_SCOPE.active, id: bookId, queuePosition: null, userId },
      });
      if (updated.count > 0) {
        appendedBookIds.push(bookId);
      }
    }

    return appendedBookIds;
  }

  async findDeletionSnapshots({
    bookIds,
    userId,
  }: {
    bookIds: string[];
    userId: string;
  }): Promise<BookDeletionSnapshot[]> {
    const ownedBooks = await this.prisma.book.findMany({
      select: { deletedAt: true, id: true },
      where: { id: { in: bookIds }, userId },
    });
    return this.buildDeletionSnapshots(
      {
        activeIds: ownedBooks.filter((book) => book.deletedAt === null).map((book) => book.id),
        trashedIds: ownedBooks.filter((book) => book.deletedAt !== null).map((book) => book.id),
        userId,
      },
      this.prisma,
    );
  }

  async findOwnedIds(
    {
      bookIds,
      userId,
    }: {
      bookIds: string[];
      userId: string;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<string[]> {
    const ownedBooks = await client.book.findMany({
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

  async findTagNamesByBookId(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Map<string, Set<string>>> {
    const books = await client.book.findMany({
      select: { id: true, tags: { select: { tag: { select: { normalizedName: true } } } } },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
    return new Map(
      books.map((book) => [
        book.id,
        new Set(book.tags.map((bookTag) => bookTag.tag.normalizedName)),
      ]),
    );
  }

  async lockDeletionSnapshots(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<BookDeletionSnapshot[]> {
    const lockedIds = await lockActiveOwnedBooks({ bookIds, userId }, client);
    const lockedIdSet = new Set(lockedIds);
    const unlockedIds = bookIds.filter((bookId) => !lockedIdSet.has(bookId));
    const trashedBooks =
      unlockedIds.length === 0
        ? []
        : await client.book.findMany({
            select: { id: true },
            where: { ...SOFT_DELETE_SCOPE.trashed, id: { in: unlockedIds }, userId },
          });

    return this.buildDeletionSnapshots(
      { activeIds: lockedIds, trashedIds: trashedBooks.map((book) => book.id), userId },
      client,
    );
  }

  async lockOwnershipSnapshots(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<LockedOwnershipSnapshot[]> {
    const lockedIds = await lockActiveOwnedBooks({ bookIds, userId }, client);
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

  async setFavorite(
    {
      bookIds,
      isFavorite,
      now,
      userId,
    }: {
      bookIds: string[];
      isFavorite: boolean;
      now: Date;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<BulkBookChange> {
    const activeBookIds = await lockActiveOwnedBooks({ bookIds, userId }, client);
    const changedBooks = await client.book.updateManyAndReturn({
      data: { favoriteAddedAt: isFavorite ? now : null, isFavorite },
      select: { id: true },
      where: {
        ...SOFT_DELETE_SCOPE.active,
        id: { in: activeBookIds },
        isFavorite: !isFavorite,
        userId,
      },
    });
    return { activeBookIds, changedBookIds: changedBooks.map((book) => book.id) };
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

  async trashActiveBooks(
    {
      bookIds,
      stamp,
      userId,
    }: {
      bookIds: string[];
      stamp: TrashStamp;
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<TrashedBookStamp[]> {
    if (bookIds.length === 0) {
      return [];
    }

    const trashed = await client.book.updateManyAndReturn({
      data: {
        ...stamp,
        queueGeneration: { increment: 1 },
        queuePosition: null,
        queuePriority: null,
        queuePriorityReason: null,
        queuePriorityReasonCustomText: null,
        queuePriorityTargetDate: null,
      },
      select: { deletedAt: true, id: true, purgeAt: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
    if (trashed.length > 0) {
      await resequenceQueue(client, userId);
    }

    return trashed.filter(isTrashed);
  }

  private async buildDeletionSnapshots(
    {
      activeIds,
      trashedIds,
      userId,
    }: {
      activeIds: string[];
      trashedIds: string[];
      userId: string;
    },
    client: Prisma.TransactionClient,
  ): Promise<BookDeletionSnapshot[]> {
    const { activeLoanBookIds, activeOrderBookIds } = await this.findActiveObligationBookIds(
      { bookIds: activeIds, userId },
      client,
    );

    return [
      ...activeIds.map((id) => ({
        hasActiveLoan: activeLoanBookIds.has(id),
        hasActiveOrderItem: activeOrderBookIds.has(id),
        id,
        state: "active" as const,
      })),
      ...trashedIds.map((id) => ({ id, state: "trashed" as const })),
    ];
  }

  private async findActiveObligationBookIds(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<{ activeLoanBookIds: Set<string>; activeOrderBookIds: Set<string> }> {
    if (bookIds.length === 0) {
      return { activeLoanBookIds: new Set(), activeOrderBookIds: new Set() };
    }

    const activeLoans = await client.bookLoan.findMany({
      distinct: ["bookId"],
      select: { bookId: true },
      where: { bookId: { in: bookIds }, status: LoanStatusSchema.enum.active },
    });
    const activeOrderBookIds = await this.bookOrderItemsRepository.findActiveBookIds(
      { bookIds, userId },
      client,
    );
    return {
      activeLoanBookIds: new Set(activeLoans.map((loan) => loan.bookId)),
      activeOrderBookIds: new Set(activeOrderBookIds),
    };
  }
}
