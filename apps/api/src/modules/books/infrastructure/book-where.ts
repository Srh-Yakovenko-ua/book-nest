import type {
  AgeCategory,
  BookFormat,
  BookLanguage,
  BookType,
  OwnershipStatus,
  PublisherPresence,
  QueuePriority,
  ReadingStatus,
} from "@app/shared";

import type { Prisma } from "../../../generated/prisma/client.js";

import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { activeSeriesWhere } from "../domain/active-series.js";
import { buildBookSearchConditions } from "./book-search.js";

export type LibraryFilter = {
  ageCategories?: AgeCategory[];
  authorIds?: string[];
  bookType?: BookType;
  formats?: BookFormat[];
  genreKeys?: string[];
  hasActiveOrder?: boolean;
  hasCover?: boolean;
  hasDedication?: boolean;
  hasRating?: boolean;
  inQueue?: boolean;
  isFavorite?: boolean;
  languages?: BookLanguage[];
  notInList?: string;
  ownershipStatuses?: OwnershipStatus[];
  pagesMax?: number;
  pagesMin?: number;
  publisherIds?: string[];
  publisherPresence?: PublisherPresence;
  queuePriorities?: QueuePriority[];
  ratingMax?: number;
  ratingMin?: number;
  readingStatuses?: ReadingStatus[];
  search?: string;
  searchGenreKeys?: string[];
  searchPublisher?: boolean;
  tagIds?: string[];
  userId: string;
  yearMax?: number;
  yearMin?: number;
};

export function buildLibraryWhere(filter: LibraryFilter): Prisma.BookWhereInput {
  const where: Prisma.BookWhereInput = { ...SOFT_DELETE_SCOPE.active, userId: filter.userId };

  if (filter.readingStatuses !== undefined) {
    where.readingStatus = { in: filter.readingStatuses };
  }
  if (filter.ownershipStatuses !== undefined) {
    where.ownershipStatus = { in: filter.ownershipStatuses };
  }
  if (filter.formats !== undefined) {
    where.formats = { hasSome: filter.formats };
  }
  if (filter.genreKeys !== undefined) {
    where.genres = { hasSome: filter.genreKeys };
  }
  if (filter.tagIds !== undefined) {
    where.tags = { some: { tagId: { in: filter.tagIds } } };
  }
  if (filter.authorIds !== undefined) {
    where.authors = { some: { authorId: { in: filter.authorIds } } };
  }
  if (filter.publisherPresence === "missing") {
    where.publisherId = null;
  } else if (filter.publisherPresence === "assigned") {
    where.publisherId = { not: null };
  } else if (filter.publisherIds !== undefined) {
    where.publisherId = { in: filter.publisherIds };
  }
  if (filter.ageCategories !== undefined) {
    where.ageCategory = { in: filter.ageCategories };
  }
  if (filter.languages !== undefined) {
    where.language = { in: filter.languages };
  }
  if (filter.bookType === "solo") {
    where.series = { isNot: activeSeriesWhere(filter.userId) };
  }
  if (filter.bookType === "series_part") {
    where.series = { is: activeSeriesWhere(filter.userId) };
  }
  if (filter.isFavorite !== undefined) {
    where.isFavorite = filter.isFavorite;
  }
  if (filter.inQueue === true) {
    where.queuePosition = { not: null };
  }
  if (filter.inQueue === false) {
    where.queuePosition = null;
  }
  if (filter.queuePriorities !== undefined) {
    where.queuePriority = { in: filter.queuePriorities };
  }
  if (filter.notInList !== undefined) {
    where.lists = { none: { listId: filter.notInList } };
  }
  if (filter.hasActiveOrder !== undefined) {
    const activeOrderItem = { cancelledAt: null, receivedAt: null };
    where.orderItems = filter.hasActiveOrder
      ? { some: activeOrderItem }
      : { none: activeOrderItem };
  }
  if (filter.hasCover === true) {
    where.coverMediaId = { not: null };
  }
  if (filter.hasCover === false) {
    where.coverMediaId = null;
  }
  if (filter.hasDedication === false) {
    where.AND = [{ OR: [{ dedication: null }, { dedication: "" }] }];
  }
  if (filter.hasDedication === true) {
    where.AND = [{ AND: [{ dedication: { not: null } }, { dedication: { not: "" } }] }];
  }

  const rating = buildIntRange({ max: filter.ratingMax, min: filter.ratingMin });
  if (rating !== undefined) {
    where.readingProgress = { is: { rating } };
  } else if (filter.hasRating === true) {
    where.readingProgress = { is: { rating: { not: null } } };
  }
  if (filter.hasRating === false) {
    where.NOT = { readingProgress: { is: { rating: { not: null } } } };
  }
  const publicationYear = buildIntRange({ max: filter.yearMax, min: filter.yearMin });
  if (publicationYear !== undefined) {
    where.publicationYear = publicationYear;
  }
  const pagesCount = buildIntRange({ max: filter.pagesMax, min: filter.pagesMin });
  if (pagesCount !== undefined) {
    where.pagesCount = pagesCount;
  }

  const searchConditions = buildBookSearchConditions({
    includePublisher: filter.searchPublisher,
    search: filter.search,
    searchGenreKeys: filter.searchGenreKeys,
  });
  if (searchConditions !== undefined) {
    where.OR = searchConditions;
  }

  return where;
}

function buildIntRange({
  max,
  min,
}: {
  max?: number;
  min?: number;
}): undefined | { gte?: number; lte?: number } {
  if (min === undefined && max === undefined) {
    return undefined;
  }
  const range: { gte?: number; lte?: number } = {};
  if (min !== undefined) {
    range.gte = min;
  }
  if (max !== undefined) {
    range.lte = max;
  }
  return range;
}
