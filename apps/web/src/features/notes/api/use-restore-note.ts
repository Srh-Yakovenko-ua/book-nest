import type { NoteDeletionResult, NoteView } from "@app/shared";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { matchesApiRoot } from "@/lib/query-keys";
import { noteControllerRestoreNote } from "@/shared/api/generated/endpoints/notes/notes";

import { refreshAfterNoteMutation } from "./note-mutation-effects";

type RestoreNoteInput = { note: NoteView; receipt: NoteDeletionResult };

export function useRestoreNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ receipt }: RestoreNoteInput) =>
      noteControllerRestoreNote(receipt.noteId, { expectedDeletedAt: receipt.deletedAt }),
    onSettled: (_data, _error, { note }) => {
      void refreshAfterNoteMutation(queryClient, { kind: "create", note });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}
