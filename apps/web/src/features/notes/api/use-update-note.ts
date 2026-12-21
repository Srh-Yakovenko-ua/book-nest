import type { NoteView, UpdateNoteInput } from "@app/shared";

import { NoteViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { noteControllerEditNote } from "@/shared/api/generated/endpoints/notes/notes";

import type { NoteRefreshTiming } from "./note-mutation-effects";

import {
  cachedBookNoteCharacterIds,
  refreshAfterNoteMutation,
  refreshNotesWhenOutcomeUnknown,
  writeUpdatedNote,
} from "./note-mutation-effects";
import { NOTE_WRITES } from "./notes-keys";

type UpdateNoteVariables = {
  input: UpdateNoteInput;
  noteId: string;
};

export function useUpdateNote({ refresh = "awaited" }: { refresh?: NoteRefreshTiming } = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ input, noteId }: UpdateNoteVariables): Promise<NoteView> => {
      const response = await noteControllerEditNote(noteId, input);
      return NoteViewSchema.parse(response);
    },
    mutationKey: NOTE_WRITES,
    onError: (error) => refreshNotesWhenOutcomeUnknown({ error, queryClient }),
    onMutate: ({ noteId }) => ({
      previousCharacterIds: cachedBookNoteCharacterIds(queryClient, { noteId }),
    }),
    onSuccess: (note, _variables, { previousCharacterIds }) => {
      writeUpdatedNote(queryClient, note);
      const refreshed = refreshAfterNoteMutation(queryClient, {
        kind: "update",
        note,
        previousCharacterIds,
      });
      return refresh === "awaited" ? refreshed : undefined;
    },
  });
}
