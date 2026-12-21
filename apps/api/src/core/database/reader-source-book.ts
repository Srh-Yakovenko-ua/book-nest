import { ReadingStatusSchema } from "@app/shared";

import type { Prisma } from "../../generated/prisma/client.js";

const READING_STATUSES_NEEDING_KNOWN_PAGE = [
  ReadingStatusSchema.enum.dnf,
  ReadingStatusSchema.enum.paused,
  ReadingStatusSchema.enum.reading,
  ReadingStatusSchema.enum.rereading,
];

export const READER_AGGREGATE_SOURCE_BOOK_WHERE = {
  OR: [
    { readingStatus: ReadingStatusSchema.enum.finished },
    {
      readingProgress: { is: { currentPage: { gt: 0 } } },
      readingStatus: { in: READING_STATUSES_NEEDING_KNOWN_PAGE },
    },
  ],
} satisfies Prisma.BookWhereInput;
