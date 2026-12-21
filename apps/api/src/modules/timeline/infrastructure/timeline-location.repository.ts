import type { Nullable, TimelineReadingPosition } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { BookSeriesLink, TimelineLocationScope } from "../domain/location-scope.js";
import type { BookReadingContext } from "./timeline.repository.js";

import { assertNever } from "../../../core/assert-never.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { NO_REVEAL } from "../domain/event-visibility.js";
import { restrictToVisible, visibleEventWhere } from "./timeline-event-visibility.js";

export type OwnedBookSeriesRow = {
  series: BookSeriesLink;
};

export type TimelineLocationUsageRow = {
  count: number;
  location: string;
};

type LocationSourceBook = {
  bookId: string;
  reader: TimelineReadingPosition;
};

type ScopeBookReaderRow = BookReadingContext & {
  bookId: string;
};

@Injectable()
export class TimelineLocationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findLocationUsage(
    books: LocationSourceBook[],
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<TimelineLocationUsageRow[]> {
    if (books.length === 0) {
      return [];
    }
    const groups = await client.bookTimelineEvent.groupBy({
      _count: { _all: true },
      by: ["location"],
      where: {
        location: { not: null },
        OR: books.map(({ bookId, reader }) =>
          restrictToVisible({
            visibility: visibleEventWhere({ reader, reveal: NO_REVEAL }),
            where: { bookId },
          }),
        ),
        timeline: SOFT_DELETE_SCOPE.active,
      },
    });

    return groups.flatMap((group) =>
      group.location === null ? [] : [{ count: group._count._all, location: group.location }],
    );
  }

  findOwnedBookSeries(
    { bookId, userId }: { bookId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<OwnedBookSeriesRow>> {
    return client.book.findFirst({
      select: { series: { select: { deletedAt: true, id: true, userId: true } } },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
  }

  async findScopeReaders(
    scope: TimelineLocationScope,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ScopeBookReaderRow[]> {
    const books = await client.book.findMany({
      select: {
        id: true,
        pagesCount: true,
        readingProgress: { select: { currentPage: true } },
        readingStatus: true,
      },
      where: buildScopeBookWhere(scope),
    });
    return books.map((book) => ({
      bookId: book.id,
      currentPage: book.readingProgress?.currentPage ?? null,
      pagesCount: book.pagesCount,
      readingStatus: ReadingStatusSchema.parse(book.readingStatus),
    }));
  }
}

function buildScopeBookWhere(scope: TimelineLocationScope): Prisma.BookWhereInput {
  switch (scope.kind) {
    case "book":
      return { ...SOFT_DELETE_SCOPE.active, id: scope.bookId };
    case "series":
      return { ...SOFT_DELETE_SCOPE.active, seriesId: scope.seriesId, userId: scope.userId };
    default:
      return assertNever(scope);
  }
}
