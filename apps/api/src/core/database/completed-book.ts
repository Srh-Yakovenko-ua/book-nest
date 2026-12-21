import type { ReadingStatus } from "@app/shared";

import { Prisma } from "../../generated/prisma/client.js";

type BookSqlAlias = "b" | "book";

const COMPLETION_IMPLYING_STATUSES = [
  "finished",
  "rereading",
] as const satisfies readonly ReadingStatus[];

const FINISHED_CYCLE_STATE = "finished";

export const COMPLETED_BOOK_WHERE = {
  OR: [
    { readingStatus: { in: [...COMPLETION_IMPLYING_STATUSES] } },
    { readingCycles: { some: { state: FINISHED_CYCLE_STATE } } },
  ],
} satisfies Prisma.BookWhereInput;

export function completedBookSql(bookAlias: BookSqlAlias): Prisma.Sql {
  const book = Prisma.raw(bookAlias);
  return Prisma.sql`(
    ${book}.reading_status IN (${Prisma.join(COMPLETION_IMPLYING_STATUSES)})
    OR EXISTS (
      SELECT 1
      FROM book_reading_cycles completed_cycle
      WHERE completed_cycle.book_id = ${book}.id
        AND completed_cycle.state = ${FINISHED_CYCLE_STATE}
    )
  )`;
}
