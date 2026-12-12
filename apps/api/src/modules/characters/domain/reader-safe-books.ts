import type { Nullable } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";

import type { SeriesWindowMember } from "./default-reader-window.js";

import { assertNever } from "../../../core/assert-never.js";
import { collectDefaultAllowedSeriesBookIds } from "./default-reader-window.js";

export type ReaderSafeBook = {
  id: string;
  readingProgress: Nullable<{ currentPage: Nullable<number> }>;
  readingStatus: string;
  seriesId: Nullable<string>;
};

export type ReaderSafeBookRule = { kind: "all" } | { kind: "through_page"; page: number };

export type ReaderSafeBookRules = ReadonlyMap<string, ReaderSafeBookRule>;

export function collectReaderSafeSeriesIds(books: readonly ReaderSafeBook[]): string[] {
  return [...new Set(books.flatMap((book) => (book.seriesId === null ? [] : [book.seriesId])))];
}

export function resolveReaderSafeBookRules({
  books,
  seriesMembers,
}: {
  books: readonly ReaderSafeBook[];
  seriesMembers: readonly SeriesWindowMember[];
}): Map<string, ReaderSafeBookRule> {
  const allowedSeriesBookIds = collectDefaultAllowedSeriesBookIds(seriesMembers);
  const rules = new Map<string, ReaderSafeBookRule>();
  for (const book of books) {
    const isInsideDefaultWindow = book.seriesId === null || allowedSeriesBookIds.has(book.id);
    if (!isInsideDefaultWindow) {
      continue;
    }
    const rule = ruleForReadingState({
      currentPage: book.readingProgress?.currentPage ?? null,
      readingStatus: book.readingStatus,
    });
    if (rule !== null) {
      rules.set(book.id, rule);
    }
  }
  return rules;
}

function isComparablePage(page: Nullable<number>): page is number {
  return page !== null && Number.isInteger(page) && page > 0;
}

function ruleForReadingState({
  currentPage,
  readingStatus,
}: {
  currentPage: Nullable<number>;
  readingStatus: string;
}): Nullable<ReaderSafeBookRule> {
  const status = ReadingStatusSchema.safeParse(readingStatus);
  if (!status.success) {
    return null;
  }
  const knownStatus = status.data;
  switch (knownStatus) {
    case "dnf":
    case "paused":
    case "reading":
      return isComparablePage(currentPage) ? { kind: "through_page", page: currentPage } : null;
    case "finished":
    case "rereading":
      return { kind: "all" };
    case "not_started":
    case "want_to_read":
      return null;
    default:
      return assertNever(knownStatus);
  }
}
