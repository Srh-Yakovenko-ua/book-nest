"use client";

import type { NoteView, UpdateNoteInput } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { toast } from "sonner";

import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useUpdateNote } from "../api/use-update-note";

type NoteToggles = {
  isPending: boolean;
  toggleFavorite: () => void;
  togglePin: () => void;
};

export function useNoteToggles(note: NoteView): NoteToggles {
  const t = useTranslations("notes.toast");
  const updateNote = useUpdateNote();
  const isSavingRef = useRef(false);

  async function toggle(input: UpdateNoteInput, successMessage: string) {
    if (updateNote.isPending || isSavingRef.current) return;
    const scope = captureSession();
    isSavingRef.current = true;
    try {
      const updated = await updateNote.mutateAsync({ input, noteId: note.id });
      linkSavedToast({ toastId: toast.success(successMessage), write: updated });
    } catch {
      if (isCurrentSession(scope)) toast.error(t("updateError"));
    } finally {
      isSavingRef.current = false;
    }
  }

  function toggleFavorite() {
    const isFavorite = !note.isFavorite;
    void toggle({ isFavorite }, t(isFavorite ? "favorited" : "unfavorited"));
  }

  function togglePin() {
    const isPinned = !note.isPinned;
    void toggle({ isPinned }, t(isPinned ? "pinned" : "unpinned"));
  }

  return { isPending: updateNote.isPending, toggleFavorite, togglePin };
}
