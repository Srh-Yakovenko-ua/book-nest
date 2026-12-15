import type { BookView, Nullable, QueuePriority, ReadingQueueItemView } from "@app/shared";

import type { FilterDimension } from "@/lib/filters/count-active-dimensions";
import type {
  BooksControllerListAgeCategoryItem,
  BooksControllerListBookType,
  BooksControllerListFormatItem,
  BooksControllerListLanguageItem,
  BooksControllerListOwnerItem,
  BooksControllerListStatusItem,
} from "@/shared/api/generated/model";

import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";
import { isRangeValid, validRangeOrAny } from "@/lib/filters/range-validation";

import type { ReadingQueueQueryState } from "./reading-queue-query";

export const QUEUE_PRIORITY_VALUES = [
  "high",
  "normal",
  "low",
] as const satisfies readonly QueuePriority[];

export type QueueFilterState = {
  ageCategory: BooksControllerListAgeCategoryItem[];
  author: string[];
  bookType: Nullable<BooksControllerListBookType>;
  format: BooksControllerListFormatItem[];
  genre: string[];
  hasCover: Nullable<boolean>;
  language: BooksControllerListLanguageItem[];
  owner: BooksControllerListOwnerItem[];
  pagesMax: Nullable<number>;
  pagesMin: Nullable<number>;
  priority: QueuePriority[];
  publisher: string[];
  ratingMax: Nullable<number>;
  ratingMin: Nullable<number>;
  status: BooksControllerListStatusItem[];
  tag: string[];
  yearMax: Nullable<number>;
  yearMin: Nullable<number>;
};

export const EMPTY_QUEUE_FILTERS: QueueFilterState = {
  ageCategory: [],
  author: [],
  bookType: null,
  format: [],
  genre: [],
  hasCover: null,
  language: [],
  owner: [],
  pagesMax: null,
  pagesMin: null,
  priority: [],
  publisher: [],
  ratingMax: null,
  ratingMin: null,
  status: [],
  tag: [],
  yearMax: null,
  yearMin: null,
};

const queueFieldsDimension = filterFieldsDimension<QueueFilterState>;

const QUEUE_FILTER_DIMENSIONS: readonly FilterDimension<QueueFilterState>[] = [
  queueFieldsDimension({ id: "priority", keys: ["priority"] }),
  queueFieldsDimension({ id: "status", keys: ["status"] }),
  queueFieldsDimension({ id: "owner", keys: ["owner"] }),
  queueFieldsDimension({ id: "format", keys: ["format"] }),
  queueFieldsDimension({ id: "genre", keys: ["genre"] }),
  queueFieldsDimension({ id: "tag", keys: ["tag"] }),
  queueFieldsDimension({ id: "ageCategory", keys: ["ageCategory"] }),
  queueFieldsDimension({ id: "language", keys: ["language"] }),
  queueFieldsDimension({ id: "author", keys: ["author"] }),
  queueFieldsDimension({ id: "publisher", keys: ["publisher"] }),
  queueFieldsDimension({ id: "bookType", keys: ["bookType"] }),
  queueFieldsDimension({ id: "rating", keys: ["ratingMin", "ratingMax"] }),
  queueFieldsDimension({ id: "year", keys: ["yearMin", "yearMax"] }),
  queueFieldsDimension({ id: "pages", keys: ["pagesMin", "pagesMax"] }),
  queueFieldsDimension({ id: "cover", keys: ["hasCover"] }),
];

export function activeQueueFilterCount(state: QueueFilterState): number {
  return countActiveDimensions(state, EMPTY_QUEUE_FILTERS, QUEUE_FILTER_DIMENSIONS);
}

export function isQueueFilterValid(state: QueueFilterState): boolean {
  return [
    { from: state.ratingMin, to: state.ratingMax },
    { from: state.yearMin, to: state.yearMax },
    { from: state.pagesMin, to: state.pagesMax },
  ].every((range) => isRangeValid(range));
}

export function matchesQueueFilters(book: BookView, state: QueueFilterState): boolean {
  if (state.status.length > 0 && !state.status.includes(book.readingStatus)) return false;
  if (state.owner.length > 0 && !state.owner.includes(book.ownershipStatus)) return false;
  if (state.format.length > 0 && !state.format.some((value) => book.formats.includes(value)))
    return false;
  if (state.genre.length > 0 && !state.genre.some((value) => book.genres.includes(value)))
    return false;
  if (state.tag.length > 0 && !state.tag.some((id) => book.tags.some((tag) => tag.id === id)))
    return false;
  if (
    state.author.length > 0 &&
    !state.author.some((id) => book.authors.some((author) => author.id === id))
  )
    return false;
  if (state.publisher.length > 0) {
    if (book.publisher === null) return false;
    if (!state.publisher.includes(book.publisher.id)) return false;
  }
  if (state.ageCategory.length > 0 && !state.ageCategory.includes(book.ageCategory)) return false;
  if (state.language.length > 0 && !state.language.includes(book.language)) return false;
  if (state.bookType !== null && book.bookType !== state.bookType) return false;
  if (state.priority.length > 0) {
    if (book.queuePriority === null) return false;
    if (!state.priority.includes(book.queuePriority)) return false;
  }
  if (!matchesRange(book.readingProgress?.rating ?? null, state.ratingMin, state.ratingMax))
    return false;
  if (!matchesRange(book.publicationYear, state.yearMin, state.yearMax)) return false;
  if (!matchesRange(book.pagesCount, state.pagesMin, state.pagesMax)) return false;
  if (state.hasCover !== null && (book.cover != null) !== state.hasCover) return false;
  return true;
}

export function matchesQueueSearch(item: ReadingQueueItemView, query: string): boolean {
  const { book } = item;
  const haystack = [
    book.title,
    book.originalTitle ?? "",
    book.series?.name ?? "",
    ...book.authors.map((author) => author.name),
    ...book.genres,
    ...book.tags.map((tag) => tag.name),
  ];
  return haystack.some((part) => part.toLowerCase().includes(query));
}

export function toQueueFilterPatch(state: QueueFilterState) {
  return {
    ageCategory: emptyToNull(state.ageCategory),
    author: emptyToNull(state.author),
    bookType: state.bookType,
    format: emptyToNull(state.format),
    genre: emptyToNull(state.genre),
    hasCover: state.hasCover,
    language: emptyToNull(state.language),
    owner: emptyToNull(state.owner),
    pagesMax: state.pagesMax,
    pagesMin: state.pagesMin,
    priority: emptyToNull(state.priority),
    publisher: emptyToNull(state.publisher),
    ratingMax: state.ratingMax,
    ratingMin: state.ratingMin,
    status: emptyToNull(state.status),
    tag: emptyToNull(state.tag),
    yearMax: state.yearMax,
    yearMin: state.yearMin,
  };
}

export function toQueueFilterState(state: ReadingQueueQueryState): QueueFilterState {
  const rating = validRangeOrAny({ from: state.ratingMin, to: state.ratingMax });
  return {
    ageCategory: state.ageCategory,
    author: state.author,
    bookType: state.bookType,
    format: state.format,
    genre: state.genre,
    hasCover: state.hasCover,
    language: state.language,
    owner: state.owner,
    pagesMax: state.pagesMax,
    pagesMin: state.pagesMin,
    priority: state.priority,
    publisher: state.publisher,
    ratingMax: rating.to,
    ratingMin: rating.from,
    status: state.status,
    tag: state.tag,
    yearMax: state.yearMax,
    yearMin: state.yearMin,
  };
}

function emptyToNull<TValue>(values: TValue[]): null | TValue[] {
  return values.length === 0 ? null : values;
}

function matchesRange(
  value: Nullable<number>,
  min: Nullable<number>,
  max: Nullable<number>,
): boolean {
  if (min !== null) {
    if (value === null) return false;
    if (value < min) return false;
  }
  if (max !== null) {
    if (value === null) return false;
    if (value > max) return false;
  }
  return true;
}
