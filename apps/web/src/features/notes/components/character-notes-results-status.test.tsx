import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";

import type { EmptyStateEntry } from "@/lib/empty-states";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import type {
  NotesArchiveEmptyReason,
  NotesArchiveListState,
} from "../model/notes-archive-list-state";
import type { CharacterNotesEmptyCopy } from "../model/use-character-notes-empty-copy";

import { makeBookNote } from "../model/notes.fixtures";
import { CharacterNotesResultsStatus } from "./character-notes-results-status";

const notesCopy = messages.notes;

const EMPTY_COPY: CharacterNotesEmptyCopy = {
  library: emptyEntry("У цій книзі ще немає нотаток"),
  search: emptyEntry("Нічого не знайдено"),
};

const READY: NotesArchiveListState = {
  isRefreshing: false,
  kind: "ready",
  nextPage: "none",
  notes: ["note-1", "note-2", "note-3"].map((id) => makeBookNote({ id })),
};

const THREE_FOUND = "Знайдено 3 нотатки";

function emptyEntry(title: string): EmptyStateEntry {
  return { desc: "", illu: "empty-notes", title };
}

function resultsStatus({
  state,
  totalCount,
}: {
  state: NotesArchiveListState;
  totalCount: number;
}) {
  return (
    <CharacterNotesResultsStatus emptyCopy={EMPTY_COPY} state={state} totalCount={totalCount} />
  );
}

describe("CharacterNotesResultsStatus", () => {
  it("announces how many notes were found", () => {
    renderWithProviders(resultsStatus({ state: READY, totalCount: 3 }));

    expect(screen.getByRole("status")).toHaveTextContent(THREE_FOUND);
  });

  it.each<{ reason: NotesArchiveEmptyReason; title: string }>([
    { reason: "library", title: EMPTY_COPY.library.title },
    { reason: "filters", title: notesCopy.archive.emptyFilters.title },
    { reason: "search", title: EMPTY_COPY.search.title },
    { reason: "spoilerCharacters", title: notesCopy.archive.emptySpoilerCharacters.title },
  ])("announces the $reason empty state by its title", ({ reason, title }) => {
    renderWithProviders(resultsStatus({ state: { kind: "empty", reason }, totalCount: 0 }));

    expect(screen.getByRole("status")).toHaveTextContent(title);
  });

  it("keeps the same status node mounted when the results turn empty", () => {
    const view = renderWithProviders(resultsStatus({ state: READY, totalCount: 3 }));
    const status = screen.getByRole("status");

    view.rerender(resultsStatus({ state: { kind: "empty", reason: "filters" }, totalCount: 0 }));

    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent(notesCopy.archive.emptyFilters.title);
    expect(status).not.toHaveTextContent(THREE_FOUND);
  });
});
