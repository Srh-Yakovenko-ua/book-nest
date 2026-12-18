import type { Nullable } from "@app/shared";

import type { ReadingProgressEventData } from "../infrastructure/books.repository.js";

import { parseIsoDate } from "../../../core/iso-date.js";

export function buildProgressEvent({
  previousPage,
  resolvedPage,
  updateDate,
}: {
  previousPage: number;
  resolvedPage: Nullable<number> | undefined;
  updateDate: string;
}): Nullable<ReadingProgressEventData> {
  if (resolvedPage === null || resolvedPage === undefined) {
    return null;
  }

  const pagesRead = resolvedPage - previousPage;
  if (pagesRead <= 0) {
    return null;
  }

  return { date: parseIsoDate(updateDate), page: resolvedPage, pagesRead };
}
