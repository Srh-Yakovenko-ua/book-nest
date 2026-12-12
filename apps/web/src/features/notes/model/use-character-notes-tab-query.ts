"use client";

import type { BookNoteSort, NoteFilter, Nullable } from "@app/shared";

import { useQueryStates } from "nuqs";
import { parseAsStringLiteral } from "nuqs/server";

import type { NotesArchiveConfig } from "./notes-archive-config";
import type { NotesDatasetParams } from "./notes-archive-query";
import type { UseNotesArchiveQueryResult } from "./use-notes-archive-query";

import { BOOK_NOTES_TAB } from "./book-notes-tab-query";
import { NOTES_ARCHIVE_CONFIG } from "./notes-archive-config";
import { NOTES_ARCHIVE, NOTES_ARCHIVE_PARSERS } from "./notes-archive-query";
import { notesArchiveQueryResult } from "./use-notes-archive-query";

export type CharacterNotesReadPolicy = "explicit" | "safe";

export type CharacterNotesTabQuery = UseNotesArchiveQueryResult & {
  bookSelection: string;
  policy: CharacterNotesReadPolicy;
};

export type CharacterNotesTabScope =
  { bookId: string; characterId: string; kind: "book" } | { characterId: string; kind: "global" };

type CharacterNotesKind = CharacterNotesTabScope["kind"];

const CHARACTER_NOTES_TAB = {
  explicitOnlyFilter: "with_spoiler" satisfies NoteFilter,
  globalOnlyBookSort: "page" satisfies BookNoteSort,
  globalSortFallback: "newest" satisfies BookNoteSort,
  sortOptions: BOOK_NOTES_TAB.sortOptions,
  urlKeys: {
    book: "noteBook",
    category: "noteCategory",
    character: "noteCharacter",
    customCategory: "noteCustomCategory",
    filter: "noteFilter",
    hasChapter: "noteHasChapter",
    hasPage: "noteHasPage",
    q: "noteQ",
    sort: "noteSort",
    view: "noteView",
  },
} as const;

const CHARACTER_NOTES_CONFIG = {
  book: {
    ...NOTES_ARCHIVE_CONFIG.books,
    copy: "character",
    dimensions: ["category", "character", "hasPage", "hasChapter"],
    sortDefault: "page",
    sortOptions: CHARACTER_NOTES_TAB.sortOptions,
    viewSwitchOnMobile: false,
  },
  global: {
    ...NOTES_ARCHIVE_CONFIG.books,
    copy: "character",
    dimensions: ["book", "category", "character", "hasPage", "hasChapter"],
    sortDefault: CHARACTER_NOTES_TAB.globalSortFallback,
    sortOptions: CHARACTER_NOTES_TAB.sortOptions,
    viewSwitchOnMobile: false,
  },
} as const satisfies Record<CharacterNotesKind, NotesArchiveConfig>;

const CHARACTER_NOTES_SHARED_PARSERS = {
  category: NOTES_ARCHIVE_PARSERS.books.category,
  character: NOTES_ARCHIVE_PARSERS.books.character,
  customCategory: NOTES_ARCHIVE_PARSERS.books.customCategory,
  filter: NOTES_ARCHIVE_PARSERS.books.filter,
  hasChapter: NOTES_ARCHIVE_PARSERS.books.hasChapter,
  hasPage: NOTES_ARCHIVE_PARSERS.books.hasPage,
  q: NOTES_ARCHIVE_PARSERS.books.q,
  view: parseAsStringLiteral(NOTES_ARCHIVE.viewModes).withDefault("list"),
};

const CHARACTER_NOTES_PARSERS = {
  book: {
    ...CHARACTER_NOTES_SHARED_PARSERS,
    sort: parseAsStringLiteral(CHARACTER_NOTES_TAB.sortOptions).withDefault(
      CHARACTER_NOTES_CONFIG.book.sortDefault,
    ),
  },
  global: {
    ...CHARACTER_NOTES_SHARED_PARSERS,
    book: NOTES_ARCHIVE_PARSERS.books.book,
    sort: parseAsStringLiteral(CHARACTER_NOTES_TAB.sortOptions).withDefault(
      CHARACTER_NOTES_CONFIG.global.sortDefault,
    ),
  },
};

export function useCharacterNotesTabQuery({
  explicitSelection,
  scope,
}: {
  explicitSelection: Nullable<string>;
  scope: CharacterNotesTabScope;
}): CharacterNotesTabQuery {
  const [bookParsed, setBookState] = useQueryStates(CHARACTER_NOTES_PARSERS.book, {
    urlKeys: CHARACTER_NOTES_TAB.urlKeys,
  });
  const [globalParsed, setGlobalState] = useQueryStates(CHARACTER_NOTES_PARSERS.global, {
    urlKeys: CHARACTER_NOTES_TAB.urlKeys,
  });
  const isGlobal = scope.kind === "global";
  const parsed = isGlobal ? globalParsed : { ...bookParsed, book: [] };
  const allowsPageSort = !isGlobal || parsed.book.length === 1;
  const sort =
    parsed.sort === CHARACTER_NOTES_TAB.globalOnlyBookSort && !allowsPageSort
      ? CHARACTER_NOTES_TAB.globalSortFallback
      : parsed.sort;
  const sortOptions = allowsPageSort
    ? CHARACTER_NOTES_TAB.sortOptions
    : CHARACTER_NOTES_TAB.sortOptions.filter(
        (option) => option !== CHARACTER_NOTES_TAB.globalOnlyBookSort,
      );
  const bookSelection = [...parsed.book].sort().join(" ");
  const policy: CharacterNotesReadPolicy =
    explicitSelection === bookSelection ? "explicit" : "safe";
  const isSafe = policy === "safe";
  const filter =
    isSafe && parsed.filter === CHARACTER_NOTES_TAB.explicitOnlyFilter
      ? NOTES_ARCHIVE.filterDefault
      : parsed.filter;
  const quickFilters = isSafe
    ? NOTES_ARCHIVE.quickFilters.filter(
        (option) => option !== CHARACTER_NOTES_TAB.explicitOnlyFilter,
      )
    : NOTES_ARCHIVE.quickFilters;
  const config: NotesArchiveConfig = {
    ...CHARACTER_NOTES_CONFIG[scope.kind],
    quickFilters,
    sortOptions,
  };
  const fixedScope: NotesDatasetParams = {
    ...(scope.kind === "book" ? { contextBookId: scope.bookId } : {}),
    contextCharacterId: scope.characterId,
    readerSafe: isSafe,
  };

  const result = notesArchiveQueryResult(
    {
      scope: "books",
      setSort: (value) => {
        const next = sortOptions.find((option) => option === value);
        if (next === undefined) return;
        if (isGlobal) void setGlobalState({ sort: next });
        else void setBookState({ sort: next });
      },
      state: { ...NOTES_ARCHIVE.emptyDimensions, ...parsed, filter, sort },
      update: (patch, options) => {
        if (isGlobal) void setGlobalState(patch, options);
        else void setBookState(patch, options);
      },
    },
    config,
  );

  return {
    ...result,
    bookSelection,
    datasetParams: { ...result.datasetParams, ...fixedScope },
    listParams: { ...result.listParams, ...fixedScope },
    policy,
  };
}

export function useCharacterNotesTabReset(): () => void {
  const [, setState] = useQueryStates(CHARACTER_NOTES_PARSERS.global, {
    urlKeys: CHARACTER_NOTES_TAB.urlKeys,
  });
  return () => void setState(null);
}
