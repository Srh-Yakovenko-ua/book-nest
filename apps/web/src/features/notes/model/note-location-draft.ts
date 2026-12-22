import type { Nullable } from "@app/shared";

import type { NoteFormInput } from "./note-form-schema";

export type FilledNoteLocation = "both" | "chapter" | "page";

export function filledNoteLocation({
  chapter,
  page,
}: Pick<NoteFormInput, "chapter" | "page">): Nullable<FilledNoteLocation> {
  const hasChapter = chapter.trim() !== "";
  if (page !== null) return hasChapter ? "both" : "page";
  return hasChapter ? "chapter" : null;
}
