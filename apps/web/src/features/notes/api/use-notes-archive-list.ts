import type { NoteView, Paginator } from "@app/shared";

import { PaginatedNotesSchema } from "@app/shared";
import { useInfiniteQuery } from "@tanstack/react-query";

import type { NotesListParams } from "../model/notes-archive-query";

import { fetchNotesArchivePage } from "./notes-archive-requests";
import { canonicalNotesParams, notesKeys, sharesNotesReadScope } from "./notes-keys";

type NotesArchivePage = Paginator<NoteView>;

export function useNotesArchiveList(params: NotesListParams) {
  const queryKey = notesKeys.archiveList(params);

  return useInfiniteQuery({
    getNextPageParam: (lastPage: NotesArchivePage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: (previousData, previousQuery) =>
      sharesNotesReadScope({ next: queryKey, previous: previousQuery?.queryKey })
        ? previousData
        : undefined,
    queryFn: async ({ pageParam, signal }): Promise<NotesArchivePage> =>
      PaginatedNotesSchema.parse(
        await fetchNotesArchivePage({
          pageNumber: pageParam,
          params: canonicalNotesParams(params),
          signal,
        }),
      ),
    queryKey,
  });
}
