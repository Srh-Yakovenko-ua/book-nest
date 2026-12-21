import type { BookView, Nullable, ReadingStatus } from "@app/shared";

import type { TimelineBulkReveal } from "./event-guard";

export type TimelineProjection = {
  bulk: Nullable<TimelineBulkReveal>;
  reader: TimelineReaderProgress;
};

export type TimelineReaderProgress = {
  currentPage: Nullable<number>;
  pagesCount: Nullable<number>;
  readingStatus: ReadingStatus;
};

type TimelineRevealParams = {
  revealAll?: "true";
  revealTimelineId?: string;
};

export function readerProgressOf(
  book: Pick<BookView, "pagesCount" | "readingProgress" | "readingStatus">,
): TimelineReaderProgress {
  return {
    currentPage: book.readingProgress?.currentPage ?? null,
    pagesCount: book.pagesCount,
    readingStatus: book.readingStatus,
  };
}

export function toRevealParams(bulk: Nullable<TimelineBulkReveal>): TimelineRevealParams {
  if (bulk === null) return {};
  return bulk.kind === "all" ? { revealAll: "true" } : { revealTimelineId: bulk.timelineId };
}
