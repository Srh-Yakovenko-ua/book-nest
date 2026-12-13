import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { NotesArchiveListState } from "./notes-archive-list-state";

export type CharacterNotesChrome =
  | { count: Nullable<number>; kind: "tools"; toolbar: CharacterNotesToolbar }
  | { kind: "headingOnly" };

export type CharacterNotesToolbar =
  | { counter: CharacterNotesToolbarCounter; kind: "shown" }
  | { kind: "hidden" }
  | { kind: "skeleton" };

export type CharacterNotesToolbarCounter =
  { kind: "none" } | { kind: "results"; shown: number; total: number } | { kind: "updating" };

type CharacterNotesChromeInput = {
  hasCriteria: boolean;
  hasKnownContent: boolean;
  isPending: boolean;
  listState: NotesArchiveListState;
  totalCount: number;
};

const UNCOUNTED_TOOLBAR: CharacterNotesToolbar = { counter: { kind: "none" }, kind: "shown" };

export function characterNotesChrome({
  hasCriteria,
  hasKnownContent,
  isPending,
  listState,
  totalCount,
}: CharacterNotesChromeInput): CharacterNotesChrome {
  if (hasCriteria) {
    return {
      count: null,
      kind: "tools",
      toolbar: criteriaToolbar({ isPending, listState, totalCount }),
    };
  }

  switch (listState.kind) {
    case "empty":
      if (listState.reason === "library") return { kind: "headingOnly" };
      return { count: null, kind: "tools", toolbar: UNCOUNTED_TOOLBAR };
    case "error":
      return { count: null, kind: "tools", toolbar: { kind: "hidden" } };
    case "loading":
      if (!isPending) return { count: null, kind: "tools", toolbar: UNCOUNTED_TOOLBAR };
      if (hasKnownContent) return { count: null, kind: "tools", toolbar: { kind: "skeleton" } };
      return { kind: "headingOnly" };
    case "ready":
      if (listState.isRefreshing) {
        return {
          count: null,
          kind: "tools",
          toolbar: { counter: { kind: "updating" }, kind: "shown" },
        };
      }
      return { count: totalCount, kind: "tools", toolbar: UNCOUNTED_TOOLBAR };
    default:
      return assertNever(listState);
  }
}

function criteriaToolbar({
  isPending,
  listState,
  totalCount,
}: Omit<CharacterNotesChromeInput, "hasCriteria" | "hasKnownContent">): CharacterNotesToolbar {
  if (isPending) return { kind: "skeleton" };
  if (listState.kind !== "ready") return UNCOUNTED_TOOLBAR;
  if (listState.isRefreshing) return { counter: { kind: "updating" }, kind: "shown" };
  return {
    counter: { kind: "results", shown: listState.notes.length, total: totalCount },
    kind: "shown",
  };
}
