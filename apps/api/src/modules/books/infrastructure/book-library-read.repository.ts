import type {
  LibrarySort,
  Nullable,
  OwnershipStatus,
  ReadingStatus,
  TagViewSource,
} from "@app/shared";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type {
  LibraryQuickCountFilters,
  LibraryQuickCountTotals,
} from "../domain/library-quick-counts.js";

import { ACTIVE_BOOK_SQL } from "../../../core/database/active-book-sql.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { inActiveSeriesSql } from "../domain/active-series.js";
import { buildLibraryWhere, type LibraryFilter } from "./book-where.js";
import { type BookWithRelations, LIBRARY_ORDER_BY, withRelations } from "./books.repository.js";

const CountRowSchema = z.object({ count: z.number() });

const FavoriteGenreCountRowSchema = z.object({ count: z.bigint(), genre: z.string() });

const FavoriteTagCountRowSchema = z.object({ count: z.bigint(), tag: z.string() });

const StoreNameRowSchema = z.object({ storeName: z.string() });

const TopGenreRowSchema = z.object({
  assignmentsTotal: z.number().int(),
  count: z.number().int(),
  key: z.string(),
});

const FavoritesSummaryCountsRowSchema = z.object({
  finished: z.number(),
  reading: z.number(),
  series: z.number(),
  solo: z.number(),
  total: z.number(),
  unrated: z.number(),
  wantToRead: z.number(),
});

const EMPTY_FAVORITES_COUNTS: z.infer<typeof FavoritesSummaryCountsRowSchema> = {
  finished: 0,
  reading: 0,
  series: 0,
  solo: 0,
  total: 0,
  unrated: 0,
  wantToRead: 0,
};

const FAVORITE_TOP_LIMIT = 3;

export type ActiveReadingRow = {
  currentPage: Nullable<number>;
  id: string;
  pagesCount: Nullable<number>;
  title: string;
};

export type TopGenresResult = {
  assignmentsTotal: number;
  genres: { count: number; key: string }[];
};

type FavoritesSummaryQuery = {
  finishedStatuses: ReadingStatus[];
  readingStatuses: ReadingStatus[];
  userId: string;
  wantToReadStatuses: ReadingStatus[];
};

type FavoritesSummaryResult = {
  averageRating: Nullable<number>;
  finished: number;
  reading: number;
  series: number;
  solo: number;
  topGenres: { count: number; genre: string }[];
  topTags: { count: number; tag: string }[];
  total: number;
  unrated: number;
  wantToRead: number;
};

type ListForLibraryInput = {
  filter: LibraryFilter;
  skip: number;
  sort: LibrarySort;
  take: number;
};

type OverviewScope = {
  ownershipStatuses?: OwnershipStatus[];
  publisherId?: string;
  userId: string;
};

@Injectable()
export class BookLibraryReadRepository {
  constructor(private readonly prisma: PrismaService) {}

  countByReadingStatuses({
    isFavorite,
    ownershipStatuses,
    publisherId,
    statuses,
    userId,
  }: OverviewScope & {
    isFavorite?: boolean;
    statuses: ReadingStatus[];
  }): Promise<number> {
    return this.prisma.book.count({
      where: buildLibraryWhere({
        isFavorite,
        ownershipStatuses,
        publisherIds: toPublisherIds(publisherId),
        readingStatuses: statuses,
        userId,
      }),
    });
  }

  countByUser({ ownershipStatuses, publisherId, userId }: OverviewScope): Promise<number> {
    return this.prisma.book.count({
      where: buildLibraryWhere({
        ownershipStatuses,
        publisherIds: toPublisherIds(publisherId),
        userId,
      }),
    });
  }

  async countDistinctAuthors({
    ownershipStatuses,
    publisherId,
    userId,
  }: OverviewScope): Promise<number> {
    const ownershipFilter =
      ownershipStatuses === undefined
        ? Prisma.empty
        : Prisma.sql`AND book.ownership_status IN (${Prisma.join(ownershipStatuses)})`;
    const rows = await this.prisma.$queryRaw(Prisma.sql`
      SELECT (count(DISTINCT book_author.author_id))::int AS "count"
      FROM book_authors book_author
      JOIN books book ON book.id = book_author.book_id
      WHERE book.user_id = ${userId}::uuid
          ${ACTIVE_BOOK_SQL}
        ${ownershipFilter}
        ${publisherFilter(publisherId)}
    `);
    return z.array(CountRowSchema).parse(rows)[0]?.count ?? 0;
  }

  async countDistinctSeries({
    ownershipStatuses,
    publisherId,
    userId,
  }: OverviewScope): Promise<number> {
    const ownershipFilter =
      ownershipStatuses === undefined
        ? Prisma.empty
        : Prisma.sql`AND book.ownership_status IN (${Prisma.join(ownershipStatuses)})`;
    const rows = await this.prisma.$queryRaw(Prisma.sql`
      SELECT (count(DISTINCT book.series_id))::int AS "count"
      FROM books book
      WHERE book.user_id = ${userId}::uuid
          ${ACTIVE_BOOK_SQL}
        AND ${inActiveSeriesSql("book")}
        ${ownershipFilter}
        ${publisherFilter(publisherId)}
    `);
    return z.array(CountRowSchema).parse(rows)[0]?.count ?? 0;
  }

  countFavorites({ ownershipStatuses, publisherId, userId }: OverviewScope): Promise<number> {
    return this.prisma.book.count({
      where: buildLibraryWhere({
        isFavorite: true,
        ownershipStatuses,
        publisherIds: toPublisherIds(publisherId),
        userId,
      }),
    });
  }

  countForLibrary({ filter }: { filter: LibraryFilter }): Promise<number> {
    return this.prisma.book.count({ where: buildLibraryWhere(filter) });
  }

  async countQuickFilters({
    filters,
  }: {
    filters: LibraryQuickCountFilters;
  }): Promise<LibraryQuickCountTotals> {
    const [
      all,
      borrowed,
      favorites,
      finished,
      inTransit,
      reading,
      series,
      solo,
      wantToBuy,
      wantToRead,
    ] = await Promise.all([
      this.countForLibrary({ filter: filters.all }),
      this.countForLibrary({ filter: filters.borrowed }),
      this.countForLibrary({ filter: filters.favorites }),
      this.countForLibrary({ filter: filters.finished }),
      this.countForLibrary({ filter: filters.in_transit }),
      this.countForLibrary({ filter: filters.reading }),
      this.countForLibrary({ filter: filters.series }),
      this.countForLibrary({ filter: filters.solo }),
      this.countForLibrary({ filter: filters.want_to_buy }),
      this.countForLibrary({ filter: filters.want_to_read }),
    ]);
    return {
      all,
      borrowed,
      favorites,
      finished,
      in_transit: inTransit,
      reading,
      series,
      solo,
      want_to_buy: wantToBuy,
      want_to_read: wantToRead,
    };
  }

  async favoritesSummary({
    finishedStatuses,
    readingStatuses,
    userId,
    wantToReadStatuses,
  }: FavoritesSummaryQuery): Promise<FavoritesSummaryResult> {
    const [countsRows, ratingAggregate, topGenreRows, topTagRows] = await Promise.all([
      this.prisma.$queryRaw(Prisma.sql`
        SELECT
          (count(*))::int AS "total",
          (count(*) FILTER (WHERE book.reading_status IN (${Prisma.join(readingStatuses)})))::int AS "reading",
          (count(*) FILTER (WHERE book.reading_status IN (${Prisma.join(finishedStatuses)})))::int AS "finished",
          (count(*) FILTER (WHERE book.reading_status IN (${Prisma.join(wantToReadStatuses)})))::int AS "wantToRead",
          (count(*) FILTER (WHERE ${inActiveSeriesSql("book")}))::int AS "series",
          (count(*) FILTER (WHERE NOT ${inActiveSeriesSql("book")}))::int AS "solo",
          (count(*) FILTER (
            WHERE book.reading_status IN (${Prisma.join(finishedStatuses)})
              AND progress.rating IS NULL
          ))::int AS "unrated"
        FROM books book
        LEFT JOIN book_reading_progress progress ON progress.book_id = book.id
        WHERE book.user_id = ${userId}::uuid
          ${ACTIVE_BOOK_SQL}
          AND book.is_favorite = true
      `),
      this.prisma.bookReadingProgress.aggregate({
        _avg: { rating: true },
        where: {
          book: { ...SOFT_DELETE_SCOPE.active, isFavorite: true, userId },
          rating: { not: null },
        },
      }),
      this.prisma.$queryRaw`
        SELECT g AS genre, count(*) AS count
        FROM books book, unnest(book.genres) AS g
        WHERE book.user_id = ${userId}::uuid
          ${ACTIVE_BOOK_SQL}
          AND book.is_favorite = true
        GROUP BY g
        ORDER BY count DESC, genre ASC
        LIMIT ${FAVORITE_TOP_LIMIT}
      `,
      this.prisma.$queryRaw`
        SELECT tag.name AS tag, count(*) AS count
        FROM book_tags book_tag
        JOIN tags tag ON tag.id = book_tag.tag_id
        JOIN books book ON book.id = book_tag.book_id
        WHERE book.user_id = ${userId}::uuid
          ${ACTIVE_BOOK_SQL}
          AND tag.user_id = ${userId}::uuid
          AND book.is_favorite = true
        GROUP BY tag.name
        ORDER BY count DESC, tag ASC
        LIMIT ${FAVORITE_TOP_LIMIT}
      `,
    ]);

    const counts =
      z.array(FavoritesSummaryCountsRowSchema).parse(countsRows)[0] ?? EMPTY_FAVORITES_COUNTS;
    const topGenres = z.array(FavoriteGenreCountRowSchema).parse(topGenreRows);
    const topTags = z.array(FavoriteTagCountRowSchema).parse(topTagRows);

    return {
      averageRating: ratingAggregate._avg.rating,
      finished: counts.finished,
      reading: counts.reading,
      series: counts.series,
      solo: counts.solo,
      topGenres: topGenres.map((row) => ({ count: Number(row.count), genre: row.genre })),
      topTags: topTags.map((row) => ({ count: Number(row.count), tag: row.tag })),
      total: counts.total,
      unrated: counts.unrated,
      wantToRead: counts.wantToRead,
    };
  }

  async listActiveReading({
    ownershipStatuses,
    statuses,
    userId,
  }: {
    ownershipStatuses?: OwnershipStatus[];
    statuses: ReadingStatus[];
    userId: string;
  }): Promise<ActiveReadingRow[]> {
    const rows = await this.prisma.book.findMany({
      select: {
        id: true,
        pagesCount: true,
        readingProgress: { select: { currentPage: true } },
        title: true,
      },
      where: buildLibraryWhere({ ownershipStatuses, readingStatuses: statuses, userId }),
    });
    return rows.map((row) => ({
      currentPage: row.readingProgress?.currentPage ?? null,
      id: row.id,
      pagesCount: row.pagesCount,
      title: row.title,
    }));
  }

  listForLibrary({ filter, skip, sort, take }: ListForLibraryInput): Promise<BookWithRelations[]> {
    return this.prisma.book.findMany({
      include: withRelations(filter.userId),
      orderBy: LIBRARY_ORDER_BY[sort],
      skip,
      take,
      where: buildLibraryWhere(filter),
    });
  }

  listRecentlyAdded({
    ownershipStatuses,
    take,
    userId,
  }: {
    ownershipStatuses?: OwnershipStatus[];
    take: number;
    userId: string;
  }): Promise<BookWithRelations[]> {
    return this.prisma.book.findMany({
      include: withRelations(userId),
      orderBy: { createdAt: "desc" },
      take,
      where: buildLibraryWhere({ ownershipStatuses, userId }),
    });
  }

  async recentPurchaseStores({
    limit,
    userId,
  }: {
    limit: number;
    userId: string;
  }): Promise<string[]> {
    const rows = await this.prisma.$queryRaw`
      WITH entered_store_name AS (
        SELECT btrim(purchase.store_name) AS store_name, purchase.created_at AS entered_at
        FROM book_purchase_info purchase
        JOIN books book ON book.id = purchase.book_id
        WHERE book.user_id = ${userId}::uuid
            ${ACTIVE_BOOK_SQL}
          AND purchase.store_name IS NOT NULL
          AND btrim(purchase.store_name) <> ''
        UNION ALL
        SELECT btrim(store_link.store_name) AS store_name, store_link.created_at AS entered_at
        FROM book_store_links store_link
        JOIN books book ON book.id = store_link.book_id
        WHERE book.user_id = ${userId}::uuid
            ${ACTIVE_BOOK_SQL}
          AND btrim(store_link.store_name) <> ''
      ),
      latest_store_name AS (
        SELECT DISTINCT ON (lower(store_name)) store_name, entered_at
        FROM entered_store_name
        ORDER BY lower(store_name), entered_at DESC, store_name ASC
      )
      SELECT store_name AS "storeName"
      FROM latest_store_name
      ORDER BY entered_at DESC, store_name ASC
      LIMIT ${limit}
    `;
    return z
      .array(StoreNameRowSchema)
      .parse(rows)
      .map((row) => row.storeName);
  }

  async topGenreKeys({
    limit,
    ownershipStatuses,
    userId,
  }: {
    limit: number;
    ownershipStatuses?: OwnershipStatus[];
    userId: string;
  }): Promise<TopGenresResult> {
    const ownershipFilter =
      ownershipStatuses === undefined
        ? Prisma.empty
        : Prisma.sql`AND book.ownership_status IN (${Prisma.join(ownershipStatuses)})`;
    const rows = await this.prisma.$queryRaw(Prisma.sql`
      SELECT
        genre_key AS "key",
        (count(*))::int AS "count",
        (sum(count(*)) OVER ())::int AS "assignmentsTotal"
      FROM books book
      CROSS JOIN LATERAL unnest(book.genres) AS genre_key
      WHERE book.user_id = ${userId}::uuid
        ${ACTIVE_BOOK_SQL}
        ${ownershipFilter}
      GROUP BY genre_key
      ORDER BY count(*) DESC, genre_key ASC
      LIMIT ${limit}
    `);
    const genres = z.array(TopGenreRowSchema).parse(rows);
    return {
      assignmentsTotal: genres[0]?.assignmentsTotal ?? 0,
      genres: genres.map((genre) => ({ count: genre.count, key: genre.key })),
    };
  }

  async topTags({
    limit,
    ownershipStatuses,
    userId,
  }: {
    limit: number;
    ownershipStatuses?: OwnershipStatus[];
    userId: string;
  }): Promise<(TagViewSource & { count: number })[]> {
    const grouped = await this.prisma.bookTag.groupBy({
      _count: { tagId: true },
      by: ["tagId"],
      orderBy: { _count: { tagId: "desc" } },
      take: limit,
      where: { book: buildLibraryWhere({ ownershipStatuses, userId }) },
    });
    if (grouped.length === 0) {
      return [];
    }
    const tags = await this.prisma.tag.findMany({
      select: { color: true, id: true, name: true },
      where: { id: { in: grouped.map((entry) => entry.tagId) } },
    });
    const tagById = new Map(tags.map((tag) => [tag.id, tag]));
    return grouped.flatMap((entry) => {
      const tag = tagById.get(entry.tagId);
      return tag === undefined ? [] : [{ ...tag, count: entry._count.tagId }];
    });
  }
}

function publisherFilter(publisherId: string | undefined): Prisma.Sql {
  return publisherId === undefined
    ? Prisma.empty
    : Prisma.sql`AND book.publisher_id = ${publisherId}::uuid`;
}

function toPublisherIds(publisherId: string | undefined): string[] | undefined {
  return publisherId === undefined ? undefined : [publisherId];
}
