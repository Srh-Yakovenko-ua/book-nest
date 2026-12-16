"use client";

import { useQueryStates } from "nuqs";

import type { NotesArchiveUrlState, UseNotesArchiveQueryResult } from "./use-notes-archive-query";

import {
  BOOK_NOTES_TAB,
  BOOK_NOTES_TAB_CONFIG,
  BOOK_NOTES_TAB_PARSERS,
  BOOK_NOTES_TAB_URL_KEYS,
  toBookNotesArchiveState,
  toBookNotesDatasetParams,
  toBookNotesListParams,
  toBookNotesUrlPatch,
} from "./book-notes-tab-query";
import { notesArchiveQueryResult } from "./use-notes-archive-query";

export function useBookNotesTabQuery(bookId: string): UseNotesArchiveQueryResult {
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
    datasetParams: toBookNotesDatasetParams(bookId, state),
    listParams: toBookNotesListParams(bookId, state),
  };
}
