import type { MoveListBookDirection, Nullable } from "@app/shared";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { StoredReturnMarker } from "../domain/list-return-plan.js";

import { ACTIVE_BOOK_SQL } from "../../../core/database/active-book-sql.js";
import { acquireAdvisoryLock, ADVISORY_LOCK_CLASS } from "../../../core/database/advisory-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { Prisma as PrismaNamespace } from "../../../generated/prisma/client.js";
import { appendBookToList } from "./book-list-membership.js";

export const LIST_LIMITS = Object.freeze({
  reorderMax: 2000,
});

export type ListMembership = {
  bookId: string;
  position: number;
};

export type ReturnMarkerWrite = {
  bookId: string;
  position: number;
  tokenHash: string;
};

type ActiveMembershipsInput = {
  listId: string;
};

type AppendManyInput = {
  bookIds: string[];
  listId: string;
};

type ApplyPositionsInput = {
  listId: string;
  positions: ListMembership[];
};

type ExpiredMarkersBatchInput = {
  expiredBefore: Date;
  limit: number;
};

type FindNeighborInput = {
  direction: MoveListBookDirection;
  listId: string;
  position: number;
};

type ItemsCountInput = {
  listId: string;
};

type ListBookInput = {
  bookId: string;
  listId: string;
};

type ListBooksInput = {
  bookIds: string[];
  listId: string;
};

type ListLockInput = {
  listId: string;
};

type MembershipListIdsInput = {
  bookId: string;
};

type OwnedBookIdsInput = {
  bookIds: string[];
  userId: string;
};

type OwnedListInput = {
  listId: string;
  userId: string;
};

type OwnedListsLockInput = {
  listIds: string[];
  userId: string;
};

type SetPositionInput = {
  bookId: string;
  listId: string;
  position: number;
};

type ShiftUpAfterInput = {
  listId: string;
  position: number;
};

type TouchListInput = {
  listId: string;
  now: Date;
  userId: string;
};

type UpsertReturnMarkersInput = {
  expiresAt: Date;
  listId: string;
  markers: ReturnMarkerWrite[];
  now: Date;
};

const RemovedMembershipRowSchema = z.object({
  bookId: z.string(),
  position: z.number().int().positive(),
});

@Injectable()
export class ListMembershipRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireListLock(
    client: Prisma.TransactionClient,
    { listId }: ListLockInput,
  ): Promise<void> {
    await acquireAdvisoryLock({ classId: ADVISORY_LOCK_CLASS.listMembership, key: listId }, client);
  }

  async append(client: Prisma.TransactionClient, { bookId, listId }: ListBookInput): Promise<void> {
    const created = await appendBookToList(client, { bookId, listId });
    if (created) {
      await this.deleteReturnMarkers(client, { bookIds: [bookId], listId });
    }
  }

  async appendMany(
    client: Prisma.TransactionClient,
    { bookIds, listId }: AppendManyInput,
  ): Promise<string[]> {
    if (bookIds.length === 0) {
      return [];
    }

    const existing = await client.bookListItem.findMany({
      select: { bookId: true },
      where: { bookId: { in: bookIds }, listId },
    });
    const existingIds = new Set(existing.map((item) => item.bookId));
    const toAppend = bookIds.filter((bookId) => !existingIds.has(bookId));
    if (toAppend.length === 0) {
      return [];
    }

    const aggregate = await client.bookListItem.aggregate({
      _max: { position: true },
      where: { listId },
    });
    const basePosition = aggregate._max.position ?? 0;

    await client.bookListItem.createMany({
      data: toAppend.map((bookId, index) => ({
        bookId,
        listId,
        position: basePosition + index + 1,
      })),
    });
    await this.deleteReturnMarkers(client, { bookIds: toAppend, listId });

    return toAppend;
  }

  async applyPositions(
    client: Prisma.TransactionClient,
    { listId, positions }: ApplyPositionsInput,
  ): Promise<void> {
    if (positions.length === 0) {
      return;
    }

    const values = PrismaNamespace.join(
      positions.map(
        ({ bookId, position }) => PrismaNamespace.sql`(${bookId}::uuid, ${position}::int)`,
      ),
    );

    await client.$executeRaw(PrismaNamespace.sql`
      UPDATE book_list_items t
      SET position = v.position
      FROM (VALUES ${values}) AS v(book_id, position)
      WHERE t.list_id = ${listId}::uuid
        AND t.book_id = v.book_id
        AND t.position <> v.position
    `);
  }

  countItems(client: Prisma.TransactionClient, { listId }: ItemsCountInput): Promise<number> {
    return client.bookListItem.count({ where: { book: SOFT_DELETE_SCOPE.active, listId } });
  }

  async deleteActiveMemberships(
    client: Prisma.TransactionClient,
    { bookIds, listId }: ListBooksInput,
  ): Promise<ListMembership[]> {
    if (bookIds.length === 0) {
      return [];
    }

    const rows = await client.$queryRaw(PrismaNamespace.sql`
      WITH ranked AS (
        SELECT item.book_id, row_number() OVER (ORDER BY item.position, item.book_id) AS list_rank
        FROM book_list_items item
        JOIN books book ON book.id = item.book_id
        WHERE item.list_id = ${listId}::uuid
          ${ACTIVE_BOOK_SQL}
      ),
      removed AS (
        DELETE FROM book_list_items target
        USING ranked
        WHERE target.list_id = ${listId}::uuid
          AND target.book_id = ranked.book_id
          AND target.book_id = ANY(${bookIds}::uuid[])
        RETURNING target.book_id, ranked.list_rank
      )
      SELECT book_id::text AS "bookId", list_rank::int AS "position"
      FROM removed
    `);
    return z.array(RemovedMembershipRowSchema).parse(rows);
  }

  async deleteExpiredReturnMarkersBatch(
    { expiredBefore, limit }: ExpiredMarkersBatchInput,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const expired = await client.listMembershipReturnMarker.findMany({
      orderBy: { expiresAt: "asc" },
      select: { id: true },
      take: limit,
      where: { expiresAt: { lte: expiredBefore } },
    });
    if (expired.length === 0) {
      return 0;
    }

    const { count } = await client.listMembershipReturnMarker.deleteMany({
      where: { id: { in: expired.map((marker) => marker.id) } },
    });
    return count;
  }

  async deleteMembership(
    client: Prisma.TransactionClient,
    { bookId, listId }: ListBookInput,
  ): Promise<void> {
    await client.bookListItem.delete({ where: { listId_bookId: { bookId, listId } } });
  }

  async deleteReturnMarkers(
    client: Prisma.TransactionClient,
    { bookIds, listId }: ListBooksInput,
  ): Promise<void> {
    if (bookIds.length === 0) {
      return;
    }
    await client.listMembershipReturnMarker.deleteMany({
      where: { bookId: { in: bookIds }, listId },
    });
  }

  findActiveMemberships(
    client: Prisma.TransactionClient,
    { listId }: ActiveMembershipsInput,
  ): Promise<ListMembership[]> {
    return client.bookListItem.findMany({
      orderBy: [{ position: "asc" }, { bookId: "asc" }],
      select: { bookId: true, position: true },
      take: LIST_LIMITS.reorderMax + 1,
      where: { book: SOFT_DELETE_SCOPE.active, listId },
    });
  }

  async findMemberBookIds(
    client: Prisma.TransactionClient,
    { bookIds, listId }: ListBooksInput,
  ): Promise<string[]> {
    if (bookIds.length === 0) {
      return [];
    }
    const items = await client.bookListItem.findMany({
      select: { bookId: true },
      where: { bookId: { in: bookIds }, listId },
    });
    return items.map((item) => item.bookId);
  }

  async findMembership(
    client: Prisma.TransactionClient,
    { bookId, listId }: ListBookInput,
  ): Promise<Nullable<ListMembership>> {
    const membership = await client.bookListItem.findUnique({
      select: { bookId: true, position: true },
      where: { listId_bookId: { bookId, listId } },
    });
    return membership;
  }

  async findMembershipListIds(
    client: Prisma.TransactionClient,
    { bookId }: MembershipListIdsInput,
  ): Promise<string[]> {
    const items = await client.bookListItem.findMany({
      select: { listId: true },
      where: { bookId },
    });
    return items.map((item) => item.listId);
  }

  findNeighbor(
    client: Prisma.TransactionClient,
    { direction, listId, position }: FindNeighborInput,
  ): Promise<Nullable<ListMembership>> {
    const where =
      direction === "up"
        ? { book: SOFT_DELETE_SCOPE.active, listId, position: { lt: position } }
        : { book: SOFT_DELETE_SCOPE.active, listId, position: { gt: position } };
    return client.bookListItem.findFirst({
      orderBy: { position: direction === "up" ? "desc" : "asc" },
      select: { bookId: true, position: true },
      where,
    });
  }

  async findOwnedActiveListId(
    client: Prisma.TransactionClient,
    { listId, userId }: OwnedListInput,
  ): Promise<Nullable<string>> {
    const list = await client.bookList.findFirst({
      select: { id: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: listId, userId },
    });
    return list?.id ?? null;
  }

  async findOwnedBookIds(
    client: Prisma.TransactionClient,
    { bookIds, userId }: OwnedBookIdsInput,
  ): Promise<string[]> {
    const owned = await client.book.findMany({
      select: { id: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
    return owned.map((book) => book.id);
  }

  findReturnMarkers(
    client: Prisma.TransactionClient,
    { bookIds, listId }: ListBooksInput,
  ): Promise<StoredReturnMarker[]> {
    return client.listMembershipReturnMarker.findMany({
      select: { bookId: true, expiresAt: true, position: true, tokenHash: true },
      where: { bookId: { in: bookIds }, listId },
    });
  }

  async lockOwnedActiveLists(
    client: Prisma.TransactionClient,
    { listIds, userId }: OwnedListsLockInput,
  ): Promise<string[]> {
    const sortedListIds = [...new Set(listIds)].sort();
    if (sortedListIds.length === 0) {
      return [];
    }

    for (const listId of sortedListIds) {
      await this.acquireListLock(client, { listId });
    }
    const activeLists = await client.bookList.findMany({
      select: { id: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: sortedListIds }, userId },
    });
    const activeListIds = new Set(activeLists.map((list) => list.id));
    return sortedListIds.filter((listId) => activeListIds.has(listId));
  }

  async resequence(client: Prisma.TransactionClient, { listId }: ListLockInput): Promise<void> {
    await client.$executeRaw(PrismaNamespace.sql`
      UPDATE book_list_items t
      SET position = ranked.rn
      FROM (
        SELECT book_id, row_number() OVER (ORDER BY position, book_id) AS rn
        FROM book_list_items
        WHERE list_id = ${listId}::uuid
      ) ranked
      WHERE t.list_id = ${listId}::uuid
        AND t.book_id = ranked.book_id
        AND t.position <> ranked.rn
    `);
  }

  async setPosition(
    client: Prisma.TransactionClient,
    { bookId, listId, position }: SetPositionInput,
  ): Promise<void> {
    await client.bookListItem.update({
      data: { position },
      where: { listId_bookId: { bookId, listId } },
    });
  }

  async shiftUpAfter(
    client: Prisma.TransactionClient,
    { listId, position }: ShiftUpAfterInput,
  ): Promise<void> {
    await client.bookListItem.updateMany({
      data: { position: { decrement: 1 } },
      where: { listId, position: { gt: position } },
    });
  }

  async touchList(
    client: Prisma.TransactionClient,
    { listId, now, userId }: TouchListInput,
  ): Promise<void> {
    await client.bookList.updateMany({ data: { updatedAt: now }, where: { id: listId, userId } });
  }

  async upsertReturnMarkers(
    client: Prisma.TransactionClient,
    { expiresAt, listId, markers, now }: UpsertReturnMarkersInput,
  ): Promise<void> {
    for (const { bookId, position, tokenHash } of markers) {
      await client.listMembershipReturnMarker.upsert({
        create: { bookId, createdAt: now, expiresAt, listId, position, tokenHash },
        update: { createdAt: now, expiresAt, position, tokenHash },
        where: { listId_bookId: { bookId, listId } },
      });
    }
  }
}
