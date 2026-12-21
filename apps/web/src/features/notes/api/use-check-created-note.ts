import type { EntityNotesView, NoteView } from "@app/shared";

import { EntityNotesViewSchema } from "@app/shared";
import { useMutation } from "@tanstack/react-query";

import { assertNever } from "@/lib/assert-never";
import {
  noteControllerListBookNotes,
  noteControllerListSeriesNotes,
} from "@/shared/api/generated/endpoints/notes/notes";

import type { NoteCreateRequest } from "../model/note-form-schema";

export function useCheckCreatedNote() {
  return useMutation({
    mutationFn: async (request: NoteCreateRequest): Promise<NoteView[]> => {
      const { notes } = await readEntityNotes(request);
      const submittedText = request.input.text.trim();
      return notes.filter(({ text }) => text.trim() === submittedText);
    },
  });
}

async function readEntityNotes(request: NoteCreateRequest): Promise<EntityNotesView> {
  switch (request.type) {
    case "book":
      return EntityNotesViewSchema.parse(await noteControllerListBookNotes(request.book.id));
    case "series":
      return EntityNotesViewSchema.parse(await noteControllerListSeriesNotes(request.series.id));
    default:
      return assertNever(request);
  }
}
