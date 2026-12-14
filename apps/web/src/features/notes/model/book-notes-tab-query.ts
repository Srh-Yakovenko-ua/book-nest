import type { BookNoteSort } from "@app/shared";

import { BookNoteSearchScopeSchema } from "@app/shared";
import { type inferParserType, parseAsStringLiteral } from "nuqs/server";

import type { NotesArchiveConfig } from "./notes-archive-config";
import type {
  NotesArchiveState,
  NotesDatasetParams,
  NotesListParams,
  NotesStatePatch,
} from "./notes-archive-query";

import { NOTES_ARCHIVE_CONFIG } from "./notes-archive-config";
import { NOTES_ARCHIVE, NOTES_ARCHIVE_PARSERS, toNotesDatasetParams } from "./notes-archive-query";

export const BOOK_NOTES_TAB = {
  draftFacetsDebounceMs: 300,
  pageSize: NOTES_ARCHIVE.pageSize,
  searchIn: BookNoteSearchScopeSchema.enum.notes,
  searchRule: NOTES_ARCHIVE_CONFIG.books.searchRule,
  sortDefault: "page",
  sortOptions: [
    "page",
    "newest",
    "oldest",
    "recently_updated",
    "pinned_first",
  ] as const satisfies readonly BookNoteSort[],
} as const;

export type BookNotesTabSort = (typeof BOOK_NOTES_TAB.sortOptions)[number];

export const BOOK_NOTES_TAB_CONFIG = {
  ...NOTES_ARCHIVE_CONFIG.books,
  dimensions: ["category", "character"],
  hasViewSwitch: false,
  sortDefault: BOOK_NOTES_TAB.sortDefault,
  sortOptions: BOOK_NOTES_TAB.sortOptions,
} as const satisfies NotesArchiveConfig;

export const BOOK_NOTES_TAB_PARSERS = {
  category: NOTES_ARCHIVE_PARSERS.books.category,
  character: NOTES_ARCHIVE_PARSERS.books.character,
  customCategory: NOTES_ARCHIVE_PARSERS.books.customCategory,
  filter: NOTES_ARCHIVE_PARSERS.books.filter,
  q: NOTES_ARCHIVE_PARSERS.books.q,
  sort: parseAsStringLiteral(BOOK_NOTES_TAB.sortOptions).withDefault(BOOK_NOTES_TAB.sortDefault),
};

export const BOOK_NOTES_TAB_URL_KEYS = {
  category: "noteCategory",
  character: "noteCharacter",
  customCategory: "noteCustomCategory",
  filter: "noteFilter",
  q: "noteQ",
  sort: "noteSort",
} as const satisfies Record<keyof typeof BOOK_NOTES_TAB_PARSERS, string>;

type BookNotesTabParsed = inferParserType<typeof BOOK_NOTES_TAB_PARSERS>;

type BookNotesUrlPatch = Pick<
  NotesStatePatch,
  "category" | "character" | "customCategory" | "filter" | "q"
>;

export const BOOK_NOTES_TAB_RESET = {
  filters: { category: null, character: null, customCategory: null, filter: null },
} as const satisfies Record<string, BookNotesUrlPatch>;

type BookNotesListParams = Extract<NotesListParams, { scope: "books" }>;

export function bookNotesFixedScope(bookId: string): NotesDatasetParams {
  return { book: [bookId], contextBookId: bookId, searchIn: BOOK_NOTES_TAB.searchIn };
}

export function toBookNotesArchiveState(parsed: BookNotesTabParsed): NotesArchiveState<"books"> {
  return { ...NOTES_ARCHIVE.emptyDimensions, ...parsed, view: "list" };
}

export function toBookNotesDatasetParams(
  bookId: string,
  state: NotesArchiveState,
): NotesDatasetParams {
  return { ...toNotesDatasetParams(BOOK_NOTES_TAB_CONFIG, state), ...bookNotesFixedScope(bookId) };
}

export function toBookNotesListParams(
  bookId: string,
  state: NotesArchiveState<"books">,
): BookNotesListParams {
  return {
    ...toBookNotesDatasetParams(bookId, state),
    filter: state.filter,
    pageSize: BOOK_NOTES_TAB.pageSize,
    scope: "books",
    sort: state.sort,
  };
}

export function toBookNotesTabSort(value: string): BookNotesTabSort {
  return (
    BOOK_NOTES_TAB.sortOptions.find((option) => option === value) ?? BOOK_NOTES_TAB.sortDefault
  );
}

export function toBookNotesUrlPatch(patch: NotesStatePatch): BookNotesUrlPatch {
  return {
    ...(patch.category === undefined ? {} : { category: patch.category }),
    ...(patch.character === undefined ? {} : { character: patch.character }),
    ...(patch.customCategory === undefined ? {} : { customCategory: patch.customCategory }),
    ...(patch.filter === undefined ? {} : { filter: patch.filter }),
    ...(patch.q === undefined ? {} : { q: patch.q }),
  };
}
