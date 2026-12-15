import { BOOK_RATING } from "@app/shared";
import {
  type inferParserType,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import { z } from "zod";

import type { ReadingQueueControllerGetQueueParams } from "@/shared/api/generated/model";

import { isInvertedRange } from "@/lib/filters/range-validation";
import { parseAsSchema } from "@/lib/parse-as-schema";
import {
  ReadingQueueControllerGetQueueAgeCategoryItem,
  ReadingQueueControllerGetQueueBookType,
  ReadingQueueControllerGetQueueFormatItem,
  ReadingQueueControllerGetQueueLanguageItem,
  ReadingQueueControllerGetQueueOwnerItem,
  ReadingQueueControllerGetQueuePriorityItem,
  ReadingQueueControllerGetQueueStatusItem,
} from "@/shared/api/generated/model";

import { activeQueueFilterCount, toQueueFilterState } from "./reading-queue-filters";

export const QUEUE_AGE_CATEGORY_VALUES = Object.values(
  ReadingQueueControllerGetQueueAgeCategoryItem,
);
export const QUEUE_BOOK_TYPE_VALUES = Object.values(ReadingQueueControllerGetQueueBookType);
export const QUEUE_FORMAT_VALUES = Object.values(ReadingQueueControllerGetQueueFormatItem);
export const QUEUE_LANGUAGE_VALUES = Object.values(ReadingQueueControllerGetQueueLanguageItem);
export const QUEUE_OWNER_VALUES = Object.values(ReadingQueueControllerGetQueueOwnerItem);
export const QUEUE_PRIORITY_FILTER_VALUES = Object.values(
  ReadingQueueControllerGetQueuePriorityItem,
);
export const QUEUE_STATUS_VALUES = Object.values(ReadingQueueControllerGetQueueStatusItem);

const queueRatingBoundSchema = z.coerce
  .number()
  .min(BOOK_RATING.min)
  .max(BOOK_RATING.max)
  .multipleOf(BOOK_RATING.step);

export const readingQueueQueryParsers = {
  ageCategory: parseAsArrayOf(parseAsStringLiteral(QUEUE_AGE_CATEGORY_VALUES)).withDefault([]),
  author: parseAsArrayOf(parseAsString).withDefault([]),
  bookType: parseAsStringLiteral(QUEUE_BOOK_TYPE_VALUES),
  format: parseAsArrayOf(parseAsStringLiteral(QUEUE_FORMAT_VALUES)).withDefault([]),
  genre: parseAsArrayOf(parseAsString).withDefault([]),
  hasCover: parseAsBoolean,
  language: parseAsArrayOf(parseAsStringLiteral(QUEUE_LANGUAGE_VALUES)).withDefault([]),
  owner: parseAsArrayOf(parseAsStringLiteral(QUEUE_OWNER_VALUES)).withDefault([]),
  pagesMax: parseAsInteger,
  pagesMin: parseAsInteger,
  priority: parseAsArrayOf(parseAsStringLiteral(QUEUE_PRIORITY_FILTER_VALUES)).withDefault([]),
  publisher: parseAsArrayOf(parseAsString).withDefault([]),
  q: parseAsString.withDefault(""),
  ratingMax: parseAsSchema(queueRatingBoundSchema),
  ratingMin: parseAsSchema(queueRatingBoundSchema),
  status: parseAsArrayOf(parseAsStringLiteral(QUEUE_STATUS_VALUES)).withDefault([]),
  tag: parseAsArrayOf(parseAsString).withDefault([]),
  yearMax: parseAsInteger,
  yearMin: parseAsInteger,
};

export type ReadingQueueQueryState = inferParserType<typeof readingQueueQueryParsers>;

type ReadingQueueRangeFlags = {
  pages: boolean;
  rating: boolean;
  year: boolean;
};

export const READING_QUEUE_FILTERS_RESET = {
  ageCategory: null,
  author: null,
  bookType: null,
  format: null,
  genre: null,
  hasCover: null,
  language: null,
  owner: null,
  pagesMax: null,
  pagesMin: null,
  priority: null,
  publisher: null,
  ratingMax: null,
  ratingMin: null,
  status: null,
  tag: null,
  yearMax: null,
  yearMin: null,
};

export function countActiveReadingQueueFilters(state: ReadingQueueQueryState): number {
  return activeQueueFilterCount(toQueueFilterState(state));
}

export function hasActiveReadingQueueSearch(state: ReadingQueueQueryState): boolean {
  return state.q.trim() !== "";
}

export function toReadingQueueParams(
  state: ReadingQueueQueryState,
): ReadingQueueControllerGetQueueParams {
  const flags = readingQueueRangeFlags(state);
  const search = state.q.trim();

  return {
    ageCategory: state.ageCategory,
    author: state.author,
    format: state.format,
    genre: state.genre,
    language: state.language,
    owner: state.owner,
    priority: state.priority,
    publisher: state.publisher,
    status: state.status,
    tag: state.tag,
    ...(state.bookType === null ? {} : { bookType: state.bookType }),
    ...(state.hasCover === null ? {} : { hasCover: String(state.hasCover) }),
    ...(search === "" ? {} : { q: search }),
    ...boundedRange({ flag: flags.pages, key: "pages", max: state.pagesMax, min: state.pagesMin }),
    ...boundedRange({
      flag: flags.rating,
      key: "rating",
      max: state.ratingMax,
      min: state.ratingMin,
    }),
    ...boundedRange({ flag: flags.year, key: "year", max: state.yearMax, min: state.yearMin }),
  };
}

function boundedRange({
  flag,
  key,
  max,
  min,
}: {
  flag: boolean;
  key: "pages" | "rating" | "year";
  max: null | number;
  min: null | number;
}): Record<string, number> {
  if (flag) return {};
  return {
    ...(min === null ? {} : { [`${key}Min`]: min }),
    ...(max === null ? {} : { [`${key}Max`]: max }),
  };
}

function readingQueueRangeFlags(state: ReadingQueueQueryState): ReadingQueueRangeFlags {
  return {
    pages: isInvertedRange({ from: state.pagesMin, to: state.pagesMax }),
    rating: isInvertedRange({ from: state.ratingMin, to: state.ratingMax }),
    year: isInvertedRange({ from: state.yearMin, to: state.yearMax }),
  };
}
