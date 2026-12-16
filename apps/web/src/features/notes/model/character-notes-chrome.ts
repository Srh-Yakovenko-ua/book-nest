import type { NotesArchiveListState } from "./notes-archive-list-state";

export type CharacterNotesChrome =
  { kind: "headingOnly" } | { kind: "tools"; toolbar: CharacterNotesToolbar };

export type CharacterNotesToolbar = "shown" | "skeleton";

type CharacterNotesChromeInput = {
  hasCriteria: boolean;
  hasKnownContent: boolean;
  isPending: boolean;
  listState: NotesArchiveListState;
};

export function characterNotesChrome({
  hasCriteria,
  hasKnownContent,
  isPending,
  listState,
}: CharacterNotesChromeInput): CharacterNotesChrome {
  const isTrueEmpty = listState.kind === "empty" && listState.reason === "library";
  if (!hasCriteria && isTrueEmpty) return { kind: "headingOnly" };
  if (!isPending) return { kind: "tools", toolbar: "shown" };
  if (hasCriteria || hasKnownContent) return { kind: "tools", toolbar: "skeleton" };
  return { kind: "headingOnly" };
}
