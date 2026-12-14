"use client";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type {
  NotesArchiveEmptyReason,
  NotesArchiveListState,
} from "../model/notes-archive-list-state";
import type { BookNotesEmptyCopy } from "../model/use-book-notes-empty-copy";

type BookNotesResultsStatusProps = {
  emptyCopy: BookNotesEmptyCopy;
  state: NotesArchiveListState;
  totalCount: number;
};

export function BookNotesResultsStatus({
  emptyCopy,
  state,
  totalCount,
}: BookNotesResultsStatusProps) {
  const t = useTranslations("notes");

  const emptyTitles = {
    filters: emptyCopy.filters.title,
    library: emptyCopy.library.title,
    search: emptyCopy.search.title,
    spoilerCharacters: t("archive.emptySpoilerCharacters.title"),
  } satisfies Record<NotesArchiveEmptyReason, string>;

  function announcement(): string {
    switch (state.kind) {
      case "empty":
        return emptyTitles[state.reason];
      case "error":
        return "";
      case "loading":
        return t("states.loading");
      case "ready":
        return t("bookTab.resultsFound", { count: totalCount });
      default:
        return assertNever(state);
    }
  }

  return (
    <p className="sr-only" role="status">
      {announcement()}
    </p>
  );
}
