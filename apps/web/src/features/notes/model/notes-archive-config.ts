import type {
  BookNoteSort,
  NoteEntityType,
  NoteFilter,
  SeriesNoteSort,
  ValueOf,
} from "@app/shared";

import { BookNoteSortSchema, NOTE_ARCHIVE_SORT_DEFAULT, SeriesNoteSortSchema } from "@app/shared";

import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";

export type NoteArchiveSort = ValueOf<NotesArchiveSortByScope>;

export type NotesArchiveConfig = {
  copy: NotesArchiveCopy;
  dimensions: readonly NotesArchiveDimension[];
  entityDimension: Extract<NotesFacetDimension, "book" | "series">;
  entityType: NoteEntityType;
  quickFilters?: readonly NoteFilter[];
  route: string;
  scope: NotesArchiveScope;
  searchRule: NotesSearchRule;
  sortDefault: NoteArchiveSort;
  sortOptions: readonly NoteArchiveSort[];
  viewSwitchOnMobile: boolean;
};

export type NotesArchiveCopy = "character" | NotesArchiveScope;

export type NotesArchiveDimension = "category" | NotesMultiDimension | NotesPresenceDimension;

export type NotesArchiveScope = "books" | "series";

export type NotesArchiveSortByScope = {
  books: BookNoteSort;
  series: SeriesNoteSort;
};

export type NotesFacetDimension = "author" | "book" | "character" | "genre" | "series";

export type NotesMultiDimension = "reading" | "status" | NotesFacetDimension;

export type NotesPresenceDimension = "hasChapter" | "hasPage";

export type NotesSearchRule = "text" | "text_or_page_number";

export type NotesSectionKey = "otherCharacters" | NotesArchiveDimension;

export const NOTES_ARCHIVE_CONFIG = {
  books: {
    copy: "books",
    dimensions: ["book", "author", "category", "character", "hasPage", "hasChapter"],
    entityDimension: "book",
    entityType: "book",
    route: "/notes/books",
    scope: "books",
    searchRule: "text_or_page_number",
    sortDefault: NOTE_ARCHIVE_SORT_DEFAULT,
    sortOptions: BookNoteSortSchema.options,
    viewSwitchOnMobile: true,
  },
  series: {
    copy: "series",
    dimensions: ["series", "author", "genre", "category", "status", "reading"],
    entityDimension: "series",
    entityType: "series",
    route: "/notes/series",
    scope: "series",
    searchRule: "text",
    sortDefault: NOTE_ARCHIVE_SORT_DEFAULT,
    sortOptions: SeriesNoteSortSchema.options,
    viewSwitchOnMobile: true,
  },
} as const satisfies Record<NotesArchiveScope, NotesArchiveConfig>;

export function notesSectionKey(
  config: Pick<NotesArchiveConfig, "copy">,
  dimension: NotesArchiveDimension,
): NotesSectionKey {
  return dimension === "character" && config.copy === "character" ? "otherCharacters" : dimension;
}

export const NOTES_ARCHIVE_SCOPE_BY_ENTITY = {
  book: "books",
  series: "series",
} as const satisfies Record<NoteEntityType, NotesArchiveScope>;

export const NOTES_ENTITY_START_HREF = {
  books: BOOK_CREATE_PATH,
  series: "/series",
} as const satisfies Record<NotesArchiveScope, string>;
