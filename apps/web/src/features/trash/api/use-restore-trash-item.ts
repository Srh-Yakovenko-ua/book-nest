import type { Nullable, TrashItemView } from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";

import {
  BookViewSchema,
  CharacterDetailsViewSchema,
  CustomListCardSchema,
  SeriesDetailsViewSchema,
} from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { bookKeys } from "@/features/books/api/book-keys";
import { refuseConflictingWrite } from "@/features/books/api/book-write-conflicts";
import { bookWriteKeys } from "@/features/books/api/book-write-keys";
import { characterChangeEffects } from "@/features/characters/api/character-change-effects";
import { matchesNotesKey } from "@/features/notes/api/notes-keys";
import { quoteChangeEffects } from "@/features/quotes/api/quote-change-effects";
import { quoteKeys } from "@/features/quotes/api/quote-keys";
import { invalidateTimelineLineQueries, timelineKeys } from "@/features/timeline/api/timeline-keys";
import { assertNever } from "@/lib/assert-never";
import { matchesAnyKeyPrefix } from "@/lib/query-keys";
import { booksControllerRestore } from "@/shared/api/generated/endpoints/books/books";
import { charactersControllerRestore } from "@/shared/api/generated/endpoints/characters/characters";
import { listsControllerRestore } from "@/shared/api/generated/endpoints/lists/lists";
import { noteControllerRestoreNote } from "@/shared/api/generated/endpoints/notes/notes";
import { bookQuotesControllerRestoreQuote } from "@/shared/api/generated/endpoints/quotes/quotes";
import { seriesControllerRestore } from "@/shared/api/generated/endpoints/series/series";
import { timelinesControllerRestoreTimeline } from "@/shared/api/generated/endpoints/timelines/timelines";

import { classifyRestoreFailure, TrashRestoreTargetError } from "../model/restore-failure";
import { trashKeys } from "./trash-keys";

const RESTORE_FAILURE_REFRESH = {
  alreadyActive: "entity",
  conflict: "none",
  parentInactive: "none",
  rejected: "none",
  stale: "trash",
  unavailable: "trash",
  unknown: "entity",
} as const satisfies Record<
  ReturnType<typeof classifyRestoreFailure>["kind"],
  "entity" | "none" | "trash"
>;

export function useRestoreTrashItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: restoreTrashItem,
    mutationKey: bookWriteKeys.presence,
    onError: async (error, item) => {
      switch (RESTORE_FAILURE_REFRESH[classifyRestoreFailure(error).kind]) {
        case "entity":
          await refreshRestoredEntity(queryClient, item);
          return;
        case "none":
          return;
        case "trash":
          await refreshTrash(queryClient);
      }
    },
    onMutate: refuseConflictingWrite,
    onSuccess: (_, item) => refreshRestoredEntity(queryClient, item),
  });
}

function parentBookId(item: TrashItemView): Nullable<string> {
  return item.parent?.type === "book" ? item.parent.id : null;
}

function refreshRestoredEntity(queryClient: QueryClient, item: TrashItemView): Promise<void> {
  const bookId = parentBookId(item);

  switch (item.entityType) {
    case "book":
      return bookChangeEffects.booksChanged(queryClient, { changes: ["restored"] });
    case "book_list":
      return bookChangeEffects.booksChanged(queryClient, { changes: ["listRestored"] });
    case "character":
      return characterChangeEffects.charactersChanged(queryClient, { change: "restored" });
    case "note": {
      const matchesParentBook = matchesAnyKeyPrefix(
        ...(bookId === null ? [] : [bookKeys.detail(bookId)]),
      );
      return refreshWithTrash(
        queryClient,
        queryClient.invalidateQueries({
          predicate: (query) => matchesNotesKey(query) || matchesParentBook(query),
        }),
      );
    }
    case "quote":
      return refreshWithTrash(
        queryClient,
        bookId === null
          ? queryClient.invalidateQueries({ queryKey: quoteKeys.root })
          : quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "created" }),
      );
    case "series":
      return bookChangeEffects.booksChanged(queryClient, { changes: ["seriesRestored"] });
    case "timeline":
      return refreshWithTrash(
        queryClient,
        bookId === null
          ? queryClient.invalidateQueries({ queryKey: timelineKeys.root })
          : invalidateTimelineLineQueries(queryClient, { bookId }),
      );
    default:
      return assertNever(item.entityType);
  }
}

function refreshTrash(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: trashKeys.root });
}

async function refreshWithTrash(queryClient: QueryClient, refreshed: Promise<void>): Promise<void> {
  await Promise.all([refreshed, refreshTrash(queryClient)]);
}

async function restoreTrashItem(item: TrashItemView): Promise<void> {
  const params = { expectedDeletedAt: item.deletedAt };

  switch (item.entityType) {
    case "book":
      BookViewSchema.parse(await booksControllerRestore(item.id, params));
      return;
    case "book_list":
      CustomListCardSchema.parse(await listsControllerRestore(item.id, params));
      return;
    case "character":
      CharacterDetailsViewSchema.parse(await charactersControllerRestore(item.id, params));
      return;
    case "note":
      await noteControllerRestoreNote(item.id, params);
      return;
    case "quote": {
      const bookId = parentBookId(item);
      if (bookId === null) throw new TrashRestoreTargetError();
      await bookQuotesControllerRestoreQuote(bookId, item.id, params);
      return;
    }
    case "series":
      SeriesDetailsViewSchema.parse(await seriesControllerRestore(item.id, params));
      return;
    case "timeline":
      await timelinesControllerRestoreTimeline(item.id, params);
      return;
    default:
      assertNever(item.entityType);
  }
}
