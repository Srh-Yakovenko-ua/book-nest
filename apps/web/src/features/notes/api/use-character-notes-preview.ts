import type { NoteView, Paginator } from "@app/shared";

import { NOTE_ARCHIVE_SORT_DEFAULT, PaginatedNotesSchema } from "@app/shared";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";

import { createLogger } from "@/lib/logger";
import { notesControllerListBookArchive } from "@/shared/api/generated/endpoints/notes/notes";

import type { NotesCharacterPreviewScope } from "./notes-keys";

import { toQueryFlag } from "./notes-archive-requests";
import { notesKeys } from "./notes-keys";

export const CHARACTER_NOTES_PREVIEW = {
  pageSize: 3,
  sort: NOTE_ARCHIVE_SORT_DEFAULT,
} as const;

const logger = createLogger("character-notes-preview");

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

export function useSafeNotesPreviewIncludes(contextCharacterId: string) {
  const queryClient = useQueryClient();

  return async (note: NoteView): Promise<boolean> => {
    const scope = { contextCharacterId, readerSafe: true } satisfies NotesCharacterPreviewScope;
    const queryKey = notesKeys.characterPreview(scope);
    const totalBefore = queryClient.getQueryData<Paginator<NoteView>>(queryKey)?.totalCount;

    try {
      const preview = await queryClient.fetchQuery({
        queryFn: ({ signal }) => fetchCharacterNotesPreview({ scope, signal }),
        queryKey,
        staleTime: 0,
      });
      const isListed = preview.items.some((item) => item.id === note.id);
      return isListed || (totalBefore !== undefined && preview.totalCount > totalBefore);
    } catch (error) {
      logger.warn("safe preview check failed", error);
      return true;
    }
  };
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
        readerSafe: toQueryFlag(scope.readerSafe),
        sort: CHARACTER_NOTES_PREVIEW.sort,
      },
      { signal },
    ),
  );
}
