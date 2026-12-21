import type { NoteView } from "@app/shared";

import { NoteViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { assertNever } from "@/lib/assert-never";
import {
  noteControllerCreateBookNote,
  noteControllerCreateSeriesNote,
} from "@/shared/api/generated/endpoints/notes/notes";

import type { NoteCreateRequest } from "../model/note-form-schema";

import { refreshAfterNoteMutation, refreshNotesWhenOutcomeUnknown } from "./note-mutation-effects";
import { NOTE_WRITES } from "./notes-keys";

export function useCreateNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (request: NoteCreateRequest): Promise<NoteView> =>
      NoteViewSchema.parse(await sendCreateNote(request)),
    mutationKey: NOTE_WRITES,
    onError: (error) => refreshNotesWhenOutcomeUnknown({ error, queryClient }),
    onSuccess: (note) => {
      void refreshAfterNoteMutation(queryClient, { kind: "create", note });
    },
  });
}

function sendCreateNote(request: NoteCreateRequest): Promise<unknown> {
  switch (request.type) {
    case "book":
      return noteControllerCreateBookNote(request.book.id, request.input);
    case "series":
      return noteControllerCreateSeriesNote(request.series.id, request.input);
    default:
      return assertNever(request);
  }
}
