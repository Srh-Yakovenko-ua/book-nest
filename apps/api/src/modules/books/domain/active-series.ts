import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { Prisma } from "../../../generated/prisma/client.js";

type BookSqlAlias = "b" | "book";

export function activeSeriesWhere(userId: string): Prisma.SeriesWhereInput {
  return { ...SOFT_DELETE_SCOPE.active, userId };
}

export function inActiveSeriesSql(bookAlias: BookSqlAlias): Prisma.Sql {
  const book = Prisma.raw(bookAlias);
  return Prisma.sql`EXISTS (
    SELECT 1
    FROM series active_series
    WHERE active_series.id = ${book}.series_id
      AND active_series.user_id = ${book}.user_id
      AND active_series.deleted_at IS NULL
  )`;
}
