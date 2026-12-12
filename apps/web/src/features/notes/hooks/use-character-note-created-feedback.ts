"use client";

import type { NoteView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useSafeNotesPreviewIncludes } from "../api/use-character-notes-preview";
import { noteEntityRefFromNote } from "../model/note-entity";

export type ShowHiddenCharacterNotes = (bookId: string) => void;

export function useCharacterNoteCreatedFeedback({
  characterId,
  onShowHidden,
}: {
  characterId: string;
  onShowHidden: Nullable<ShowHiddenCharacterNotes>;
}): (note: NoteView) => void {
  const tToast = useTranslations("notes.toast");
  const includesNote = useSafeNotesPreviewIncludes(characterId);

  async function announceIfHidden(note: NoteView) {
    if (await includesNote(note)) return;
    const entity = noteEntityRefFromNote(note);
    const bookId = entity?.type === "book" ? entity.book.id : null;
    toast.success(tToast("createdHidden"), {
      action:
        bookId === null || onShowHidden === null
          ? undefined
          : { label: tToast("showHidden"), onClick: () => onShowHidden(bookId) },
      id: note.id,
    });
  }

  return (note) => {
    toast.success(tToast("created"), { id: note.id });
    void announceIfHidden(note);
  };
}
