import { readerDaySql } from "../../../core/database/reader-day-sql.js";
import { Prisma } from "../../../generated/prisma/client.js";

export function orderPlacedOnSql(timeZone: string): Prisma.Sql {
  return Prisma.sql`COALESCE(
    book_order.order_date,
    ${readerDaySql({ instant: Prisma.sql`book_order.created_at`, timeZone })}
  )`;
}
