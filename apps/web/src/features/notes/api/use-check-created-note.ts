import type { NoteView } from "@app/shared";

import { useMutation } from "@tanstack/react-query";

import type { NoteCreateRequest } from "../model/note-form-schema";

import { readEntityNotes } from "./read-entity-notes";

export function useCheckCreatedNote() {
  return useMutation({
    mutationFn: async (request: NoteCreateRequest): Promise<NoteView[]> => {
      const { notes } = await readEntityNotes(request);
      const submittedText = request.input.text.trim();
      return notes.filter(({ text }) => text.trim() === submittedText);
    },
  });
}
