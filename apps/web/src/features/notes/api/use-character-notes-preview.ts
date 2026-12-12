import type { NoteView, Paginator } from "@app/shared";

import { NOTE_ARCHIVE_SORT_DEFAULT, PaginatedNotesSchema } from "@app/shared";
import { skipToken, useQuery } from "@tanstack/react-query";

import { notesControllerListBookArchive } from "@/shared/api/generated/endpoints/notes/notes";

import type { NotesCharacterPreviewScope } from "./notes-keys";

import { notesKeys } from "./notes-keys";

export const CHARACTER_NOTES_PREVIEW = {
  pageSize: 3,
  sort: NOTE_ARCHIVE_SORT_DEFAULT,
} as const;

export function useCharacterNotesPreview({
  enabled,
  scope,
}: {
  enabled: boolean;
  scope: NotesCharacterPreviewScope;
}) {
  return useQuery({
    queryFn: enabled ? ({ signal }) => fetchCharacterNotesPreview({ scope, signal }) : skipToken,
    queryKey: notesKeys.characterPreview(scope),
  });
}

async function fetchCharacterNotesPreview({
  scope,
  signal,
}: {
  scope: NotesCharacterPreviewScope;
  signal: AbortSignal;
}): Promise<Paginator<NoteView>> {
  return PaginatedNotesSchema.parse(
    await notesControllerListBookArchive(
      {
        contextCharacterId: scope.contextCharacterId,
        pageNumber: 1,
        pageSize: CHARACTER_NOTES_PREVIEW.pageSize,
        sort: CHARACTER_NOTES_PREVIEW.sort,
      },
      { signal },
    ),
  );
}
