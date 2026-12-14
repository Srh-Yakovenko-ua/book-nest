"use client";

import { useQueryStates } from "nuqs";

import type { NotesArchiveUrlState, UseNotesArchiveQueryResult } from "./use-notes-archive-query";

import {
  BOOK_NOTES_TAB,
  BOOK_NOTES_TAB_CONFIG,
  BOOK_NOTES_TAB_PARSERS,
  BOOK_NOTES_TAB_RESET,
  BOOK_NOTES_TAB_URL_KEYS,
  toBookNotesArchiveState,
  toBookNotesDatasetParams,
  toBookNotesListParams,
  toBookNotesUrlPatch,
} from "./book-notes-tab-query";
import { NOTES_ARCHIVE } from "./notes-archive-query";
import { notesArchiveQueryResult } from "./use-notes-archive-query";

export type UseBookNotesTabQueryResult = UseNotesArchiveQueryResult & {
  clearFilters: () => void;
  hasFiltersBesidesSearch: boolean;
};

export function useBookNotesTabQuery(bookId: string): UseBookNotesTabQueryResult {
  const [parsed, setState] = useQueryStates(BOOK_NOTES_TAB_PARSERS, {
    urlKeys: BOOK_NOTES_TAB_URL_KEYS,
  });
  const state = toBookNotesArchiveState(parsed);
  const update: NotesArchiveUrlState["update"] = (patch, options) =>
    void setState(toBookNotesUrlPatch(patch), options);

  const result = notesArchiveQueryResult(
    {
      scope: "books",
      setSort: (value) => {
        const sort = BOOK_NOTES_TAB.sortOptions.find((option) => option === value);
        if (sort !== undefined) void setState({ sort });
      },
      state,
      update,
    },
    BOOK_NOTES_TAB_CONFIG,
  );

  return {
    ...result,
    clearFilters: () => update(BOOK_NOTES_TAB_RESET.filters),
    datasetParams: toBookNotesDatasetParams(bookId, state),
    hasFiltersBesidesSearch:
      state.filter !== NOTES_ARCHIVE.filterDefault || result.activeDimensionCount > 0,
    listParams: toBookNotesListParams(bookId, state),
  };
}
