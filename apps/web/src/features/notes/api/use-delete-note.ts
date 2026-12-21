import type { NoteDeletionResult, NoteView } from "@app/shared";

import { NoteDeletionResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { matchesApiRoot } from "@/lib/query-keys";
import { noteControllerDeleteNote } from "@/shared/api/generated/endpoints/notes/notes";

import { refreshAfterNoteMutation } from "./note-mutation-effects";
import { NOTE_WRITES } from "./notes-keys";

export function useDeleteNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (note: NoteView): Promise<NoteDeletionResult> =>
      NoteDeletionResultSchema.parse(await noteControllerDeleteNote(note.id)),
    mutationKey: NOTE_WRITES,
    onError: (error, note) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void refreshAfterNoteMutation(queryClient, { kind: "delete", note });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
    onSuccess: (_receipt, note) => {
      void refreshAfterNoteMutation(queryClient, { kind: "delete", note });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}
