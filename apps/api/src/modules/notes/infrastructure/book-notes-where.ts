import type { BookNoteSearchScope, NoteCategory, NoteFilter } from "@app/shared";

import { BookNoteSearchScopeSchema, NOTE_INPUT_LIMITS, NoteEntityTypeSchema } from "@app/shared";

import type { Prisma } from "../../../generated/prisma/client.js";

import { escapeLikePattern } from "../../../core/database/like-pattern.js";
import { READER_AGGREGATE_SOURCE_BOOK_WHERE } from "../../../core/database/reader-source-book.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { buildBookTextSearchConditions } from "../../books/index.js";
import { hasValues } from "./note-archive-filters.js";
import { matchNoteOwnText, NOTE_QUICK_FILTER_WHERE, NOTE_UNMARKED } from "./note-quick-filter.js";

export type BookNotesDataset = {
  authorIds: string[] | undefined;
  bookIds: string[] | undefined;
  categories: NoteCategory[] | undefined;
  characterIds: string[] | undefined;
  contextBookId: string | undefined;
  contextCharacterId: string | undefined;
  customCategories: string[] | undefined;
  hasChapter: boolean | undefined;
  hasPage: boolean | undefined;
  includeHiddenSearch: boolean;
  search: string | undefined;
  searchIn: BookNoteSearchScope;
  userId: string;
};

export function buildBookNotesWhere({
  dataset,
  quickFilter,
}: {
  dataset: BookNotesDataset;
  quickFilter: NoteFilter;
}): Prisma.NoteWhereInput {
  return { AND: [buildBookNotesDatasetWhere(dataset), NOTE_QUICK_FILTER_WHERE[quickFilter]] };
}

function buildBookNotesDatasetWhere({
  authorIds,
  bookIds,
  categories,
  characterIds,
  contextBookId,
  contextCharacterId,
  customCategories,
  hasChapter,
  hasPage,
  includeHiddenSearch,
  search,
  searchIn,
  userId,
}: BookNotesDataset): Prisma.NoteWhereInput {
  const conditions: Prisma.NoteWhereInput[] = [
    {
      ...SOFT_DELETE_SCOPE.active,
      book: SOFT_DELETE_SCOPE.active,
      entityType: NoteEntityTypeSchema.enum.book,
      userId,
    },
  ];

  if (contextBookId !== undefined) {
    conditions.push({ bookId: contextBookId });
  }
  if (contextCharacterId !== undefined) {
    conditions.push(linksActiveCharacter({ characterId: contextCharacterId, userId }));
  }
  if (drawsFromReaderAggregate({ bookIds, contextBookId, contextCharacterId })) {
    conditions.push({ book: READER_AGGREGATE_SOURCE_BOOK_WHERE });
  }

  if (hasValues(bookIds)) {
    conditions.push({ bookId: { in: bookIds } });
  }
  if (hasValues(characterIds)) {
    conditions.push(NOTE_UNMARKED.where);
    conditions.push(linksActiveCharacter({ characterId: { in: characterIds }, userId }));
  }
  if (hasValues(authorIds)) {
    conditions.push({ book: { authors: { some: { authorId: { in: authorIds } } } } });
  }

  const categoryDimension = buildNoteCategoryDimension({ categories, customCategories });
  if (categoryDimension !== undefined) {
    conditions.push(categoryDimension);
  }

  if (hasPage !== undefined) {
    conditions.push({ page: hasPage ? { not: null } : null });
  }
  if (hasChapter !== undefined) {
    conditions.push(NOTE_UNMARKED.where);
    conditions.push({ chapter: hasChapter ? { not: null } : null });
  }

  if (search !== undefined) {
    conditions.push(buildBookNoteSearchCondition({ includeHiddenSearch, search, searchIn }));
  }

  return { AND: conditions };
}

function buildBookNoteSearchCondition({
  includeHiddenSearch,
  search,
  searchIn,
}: {
  includeHiddenSearch: boolean;
  search: string;
  searchIn: BookNoteSearchScope;
}): Prisma.NoteWhereInput {
  const contains = { contains: escapeLikePattern(search), mode: "insensitive" } as const;
  const bookConditions =
    searchIn === BookNoteSearchScopeSchema.enum.notes
      ? []
      : buildBookTextSearchConditions(search).map((condition) => ({ book: condition }));
  const exactPage = parseExactPageSearch(search);
  const pageConditions = exactPage === undefined ? [] : [{ page: exactPage }];

  return {
    OR: [
      ...bookConditions,
      ...pageConditions,
      matchNoteOwnText({
        conditions: [
          { text: contains },
          { title: contains },
          { chapter: contains },
          { customCategory: contains },
        ],
        includeHiddenSearch,
      }),
    ],
  };
}

function buildNoteCategoryDimension({
  categories,
  customCategories,
}: {
  categories: NoteCategory[] | undefined;
  customCategories: string[] | undefined;
}): Prisma.NoteWhereInput | undefined {
  const alternatives: Prisma.NoteWhereInput[] = [];
  if (hasValues(categories)) {
    alternatives.push({ category: { in: categories } });
  }
  if (hasValues(customCategories)) {
    alternatives.push({ ...NOTE_UNMARKED.where, customCategory: { in: customCategories } });
  }
  return alternatives.length === 0 ? undefined : { OR: alternatives };
}

function drawsFromReaderAggregate({
  bookIds,
  contextBookId,
  contextCharacterId,
}: Pick<BookNotesDataset, "bookIds" | "contextBookId" | "contextCharacterId">): boolean {
  return contextCharacterId !== undefined && contextBookId === undefined && !hasValues(bookIds);
}

function linksActiveCharacter({
  characterId,
  userId,
}: {
  characterId: Prisma.BookCharacterWhereInput["characterId"];
  userId: string;
}): Prisma.NoteWhereInput {
  return {
    characterLinks: {
      some: { bookCharacter: { character: { ...SOFT_DELETE_SCOPE.active, userId }, characterId } },
    },
  };
}

function parseExactPageSearch(search: string): number | undefined {
  const parsedPage = Number.parseInt(search, 10);
  const isExactPositivePage =
    Number.isInteger(parsedPage) &&
    parsedPage > 0 &&
    parsedPage <= NOTE_INPUT_LIMITS.pageMax &&
    String(parsedPage) === search;
  return isExactPositivePage ? parsedPage : undefined;
}
