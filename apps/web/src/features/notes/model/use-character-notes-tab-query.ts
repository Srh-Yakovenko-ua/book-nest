"use client";

import { useQueryStates } from "nuqs";
import { parseAsStringLiteral } from "nuqs/server";

import { assertNever } from "@/lib/assert-never";
import { historyStepFor } from "@/lib/history-step";

import type { BookNotesTabSort } from "./book-notes-tab-query";
import type { NotesArchiveConfig } from "./notes-archive-config";
import type { NotesArchiveState, NotesDatasetParams } from "./notes-archive-query";
import type { UseNotesArchiveQueryResult } from "./use-notes-archive-query";

import { BOOK_NOTES_TAB } from "./book-notes-tab-query";
import { NOTES_ARCHIVE_CONFIG } from "./notes-archive-config";
import {
  hasActiveNotesFilters,
  NOTES_ARCHIVE,
  NOTES_ARCHIVE_PARSERS,
  notesClearAllPatch,
} from "./notes-archive-query";
import { notesArchiveQueryResult } from "./use-notes-archive-query";

export type CharacterNotesTabScope =
  | { bookId: string; characterId: string; kind: "book" }
  | { bookIds: readonly string[]; characterId: string; kind: "subset" }
  | { characterId: string; kind: "global" };

type CharacterNotesSorting = {
  sortDefault: BookNotesTabSort;
  sortOptions: readonly BookNotesTabSort[];
};

type UseCharacterNotesTabQueryResult = UseNotesArchiveQueryResult & {
  hasFiltersBesidesSearch: boolean;
};

const MANY_BOOKS_SORTING: CharacterNotesSorting = {
  sortDefault: "newest",
  sortOptions: BOOK_NOTES_TAB.sortOptions.filter((option) => option !== "page"),
};

const CHARACTER_NOTES_SORTING: Record<CharacterNotesTabScope["kind"], CharacterNotesSorting> = {
  book: { sortDefault: BOOK_NOTES_TAB.sortDefault, sortOptions: BOOK_NOTES_TAB.sortOptions },
  global: MANY_BOOKS_SORTING,
  subset: MANY_BOOKS_SORTING,
};

const CHARACTER_NOTES_CONFIG = {
  ...NOTES_ARCHIVE_CONFIG.books,
  copy: "character",
  dimensions: ["category", "character", "hasPage", "hasChapter"],
  viewSwitchOnMobile: false,
} as const satisfies NotesArchiveConfig;

const CHARACTER_NOTES_URL_KEYS = {
  category: "noteCategory",
  character: "noteCharacter",
  customCategory: "noteCustomCategory",
  filter: "noteFilter",
  hasChapter: "noteHasChapter",
  hasPage: "noteHasPage",
  q: "noteQ",
  sort: "noteSort",
  view: "noteView",
} as const;

const CHARACTER_NOTES_PARSERS = {
  category: NOTES_ARCHIVE_PARSERS.books.category,
  character: NOTES_ARCHIVE_PARSERS.books.character,
  customCategory: NOTES_ARCHIVE_PARSERS.books.customCategory,
  filter: NOTES_ARCHIVE_PARSERS.books.filter,
  hasChapter: NOTES_ARCHIVE_PARSERS.books.hasChapter,
  hasPage: NOTES_ARCHIVE_PARSERS.books.hasPage,
  q: NOTES_ARCHIVE_PARSERS.books.q,
  sort: parseAsStringLiteral(BOOK_NOTES_TAB.sortOptions),
  view: parseAsStringLiteral(NOTES_ARCHIVE.viewModes).withDefault("list"),
};

export function useCharacterNotesTabQuery(
  scope: CharacterNotesTabScope,
): UseCharacterNotesTabQueryResult {
  const [parsed, setState] = useQueryStates(CHARACTER_NOTES_PARSERS, {
    urlKeys: CHARACTER_NOTES_URL_KEYS,
  });
  const { sortDefault, sortOptions } = CHARACTER_NOTES_SORTING[scope.kind];
  const config: NotesArchiveConfig = { ...CHARACTER_NOTES_CONFIG, sortDefault, sortOptions };
  const state: NotesArchiveState<"books"> = {
    ...NOTES_ARCHIVE.emptyDimensions,
    ...parsed,
    sort: sortOptions.find((option) => option === parsed.sort) ?? sortDefault,
  };
  const fixedScope = fixedScopeParams(scope);
  const hasFiltersBesidesSearch =
    scope.kind === "subset" || hasActiveNotesFilters(config, { ...state, q: "" });

  const result = notesArchiveQueryResult(
    {
      scope: "books",
      setSort: (value) => {
        const next = sortOptions.find((option) => option === value);
        if (next !== undefined) void setState({ sort: next === sortDefault ? null : next });
      },
      state,
      update: (patch, options) => void setState(patch, options),
    },
    config,
  );

  return {
    ...result,
    datasetParams: { ...result.datasetParams, ...fixedScope },
    hasActiveFilters: result.hasActiveSearch || hasFiltersBesidesSearch,
    hasFiltersBesidesSearch,
    listParams: { ...result.listParams, ...fixedScope },
  };
}

export function useCharacterNotesTabReset(): () => void {
  const [state, setState] = useQueryStates(CHARACTER_NOTES_PARSERS, {
    urlKeys: CHARACTER_NOTES_URL_KEYS,
  });
  return () => {
    const patch = notesClearAllPatch(CHARACTER_NOTES_CONFIG);
    const history = historyStepFor({ parsers: CHARACTER_NOTES_PARSERS, patch, state });
    void setState(patch, { history });
  };
}

function fixedScopeParams(scope: CharacterNotesTabScope): NotesDatasetParams {
  switch (scope.kind) {
    case "book":
      return { contextBookId: scope.bookId, contextCharacterId: scope.characterId };
    case "global":
      return { contextCharacterId: scope.characterId };
    case "subset":
      return { book: [...scope.bookIds], contextCharacterId: scope.characterId };
    default:
      return assertNever(scope);
  }
}
