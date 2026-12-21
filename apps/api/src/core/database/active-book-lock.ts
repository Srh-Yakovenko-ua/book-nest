import type { Nullable } from "@app/shared";

import { z } from "zod";

import type { Prisma } from "../../generated/prisma/client.js";

const LockedBookRowsSchema = z.array(z.object({ id: z.uuid() }));

const LockedBookDeletionStateSchema = z.array(z.object({ deletedAt: z.date().nullable() }));

export async function lockActiveOwnedBooks(
  { bookIds, userId }: { bookIds: string[]; userId: string },
  client: Prisma.TransactionClient,
): Promise<string[]> {
  const uniqueBookIds = [...new Set(bookIds)];
  if (uniqueBookIds.length === 0) {
    return [];
  }

  const lockedRows = await client.$queryRaw`
    SELECT book.id::text AS "id"
    FROM books book
    WHERE book.id = ANY(${uniqueBookIds}::uuid[])
      AND book.user_id = ${userId}::uuid
      AND book.deleted_at IS NULL
    ORDER BY book.id
    FOR NO KEY UPDATE
  `;
  return LockedBookRowsSchema.parse(lockedRows).map((row) => row.id);
}

export async function lockOwnedBookDeletionState(
  { bookId, userId }: { bookId: string; userId: string },
  client: Prisma.TransactionClient,
): Promise<Nullable<{ deletedAt: Nullable<Date> }>> {
  const lockedRows = await client.$queryRaw`
    SELECT book.deleted_at AS "deletedAt"
    FROM books book
    WHERE book.id = ${bookId}::uuid
      AND book.user_id = ${userId}::uuid
    FOR UPDATE
  `;
  return LockedBookDeletionStateSchema.parse(lockedRows).at(0) ?? null;
}
