import type { BookNoteSearchScope, NoteCategory, NoteFilter } from "@app/shared";

import { BookNoteSearchScopeSchema, NOTE_INPUT_LIMITS, NoteEntityTypeSchema } from "@app/shared";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { ReaderSafeBookRules } from "../../characters/index.js";

import { assertNever } from "../../../core/assert-never.js";
import { escapeLikePattern } from "../../../core/database/like-pattern.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { buildBookTextSearchConditions } from "../../books/index.js";
import { hasValues } from "./note-archive-filters.js";
import { NOTE_QUICK_FILTER_WHERE } from "./note-quick-filter.js";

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
  readerSafety: BookNotesReaderSafety;
  search: string | undefined;
  searchIn: BookNoteSearchScope;
  userId: string;
};

export type BookNotesReaderSafety = { kind: "off" } | { kind: "on"; rules: ReaderSafeBookRules };

export const BOOK_NOTES_READER_SAFETY_OFF: BookNotesReaderSafety = { kind: "off" };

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
  readerSafety,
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
  const readerSafetyCondition = buildReaderSafetyWhere(readerSafety);
  if (readerSafetyCondition !== undefined) {
    conditions.push(readerSafetyCondition);
  }

  if (hasValues(bookIds)) {
    conditions.push({ bookId: { in: bookIds } });
  }
  if (hasValues(characterIds)) {
    conditions.push({ isSpoiler: false });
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
    conditions.push({ chapter: hasChapter ? { not: null } : null });
  }

  if (search !== undefined) {
    conditions.push({ OR: buildBookNoteSearchConditions({ search, searchIn }) });
  }

  return { AND: conditions };
}

function buildBookNoteSearchConditions({
  search,
  searchIn,
}: {
  search: string;
  searchIn: BookNoteSearchScope;
}): Prisma.NoteWhereInput[] {
  const contains = { contains: escapeLikePattern(search), mode: "insensitive" } as const;
  const bookConditions =
    searchIn === BookNoteSearchScopeSchema.enum.notes
      ? []
      : buildBookTextSearchConditions(search).map((condition) => ({ book: condition }));
  const conditions: Prisma.NoteWhereInput[] = [
    { text: contains },
    { title: contains },
    ...bookConditions,
    { chapter: contains },
    { customCategory: contains },
  ];

  const exactPage = parseExactPageSearch(search);
  if (exactPage !== undefined) {
    conditions.push({ page: exactPage });
  }

  return conditions;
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
    alternatives.push({ customCategory: { in: customCategories } });
  }
  return alternatives.length === 0 ? undefined : { OR: alternatives };
}

function buildReaderSafeNotesWhere(rules: ReaderSafeBookRules): Prisma.NoteWhereInput {
  const fullyVisibleBookIds: string[] = [];
  const pageBounded: Prisma.NoteWhereInput[] = [];
  for (const [bookId, rule] of rules) {
    if (rule.kind === "all") {
      fullyVisibleBookIds.push(bookId);
      continue;
    }
    pageBounded.push({ bookId, page: { lte: rule.page } });
  }
  return { isSpoiler: false, OR: [{ bookId: { in: fullyVisibleBookIds } }, ...pageBounded] };
}

function buildReaderSafetyWhere(
  readerSafety: BookNotesReaderSafety,
): Prisma.NoteWhereInput | undefined {
  switch (readerSafety.kind) {
    case "off":
      return undefined;
    case "on":
      return buildReaderSafeNotesWhere(readerSafety.rules);
    default:
      return assertNever(readerSafety);
  }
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
