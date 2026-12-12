import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";

export type NoteReaderBookRow = Prisma.BookGetPayload<{ select: typeof noteReaderBookSelect }>;

export type NoteSeriesWindowMemberRow = Prisma.BookGetPayload<{
  select: typeof noteSeriesWindowMemberSelect;
}>;

const noteReaderBookSelect = {
  id: true,
  readingProgress: { select: { currentPage: true } },
  readingStatus: true,
  seriesId: true,
} satisfies Prisma.BookSelect;

const noteSeriesWindowMemberSelect = {
  createdAt: true,
  id: true,
  partNumber: true,
  readingProgress: { select: { finishedAt: true } },
  seriesId: true,
} satisfies Prisma.BookSelect;

const SERIES_WINDOW_MEMBER_ORDER_BY: Prisma.BookOrderByWithRelationInput[] = [
  { partNumber: { nulls: "last", sort: "asc" } },
  { createdAt: "asc" },
];

@Injectable()
export class NoteReaderBooksRepository {
  constructor(private readonly prisma: PrismaService) {}

  listCharacterReaderBooks({
    characterId,
    userId,
  }: {
    characterId: string;
    userId: string;
  }): Promise<NoteReaderBookRow[]> {
    return this.prisma.book.findMany({
      select: noteReaderBookSelect,
      where: {
        ...SOFT_DELETE_SCOPE.active,
        bookCharacters: {
          some: { character: { ...SOFT_DELETE_SCOPE.active, userId }, characterId },
        },
        userId,
      },
    });
  }

  listSeriesWindowMembers({
    seriesIds,
    userId,
  }: {
    seriesIds: string[];
    userId: string;
  }): Promise<NoteSeriesWindowMemberRow[]> {
    if (seriesIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.prisma.book.findMany({
      orderBy: SERIES_WINDOW_MEMBER_ORDER_BY,
      select: noteSeriesWindowMemberSelect,
      where: { ...SOFT_DELETE_SCOPE.active, seriesId: { in: seriesIds }, userId },
    });
  }
}
