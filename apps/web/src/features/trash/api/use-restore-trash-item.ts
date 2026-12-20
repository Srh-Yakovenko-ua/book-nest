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
  alreadyActive: { entity: true, trash: true },
  conflict: { entity: false, trash: false },
  parentInactive: { entity: false, trash: false },
  rejected: { entity: false, trash: false },
  stale: { entity: false, trash: true },
  unavailable: { entity: false, trash: true },
  unknown: { entity: true, trash: true },
} as const satisfies Record<
  ReturnType<typeof classifyRestoreFailure>["kind"],
  { entity: boolean; trash: boolean }
>;

export function useRestoreTrashItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: restoreTrashItem,
    onError: async (error, item) => {
      const refresh = RESTORE_FAILURE_REFRESH[classifyRestoreFailure(error).kind];
      if (refresh.entity) refreshRestoredEntity(queryClient, item);
      if (refresh.trash) await refreshTrash(queryClient);
    },
    onSuccess: (_, item) => {
      refreshRestoredEntity(queryClient, item);
      return refreshTrash(queryClient);
    },
  });
}

function parentBookId(item: TrashItemView): Nullable<string> {
  return item.parent?.type === "book" ? item.parent.id : null;
}

function refreshRestoredEntity(queryClient: QueryClient, item: TrashItemView): void {
  const bookId = parentBookId(item);

  switch (item.entityType) {
    case "book":
      void bookChangeEffects.booksChanged(queryClient, { changes: ["created", "removed"] });
      return;
    case "book_list":
      void bookChangeEffects.booksChanged(queryClient, { changes: ["listed"] });
      return;
    case "character":
      void characterChangeEffects.charactersChanged(queryClient, { change: "restored" });
      return;
    case "note": {
      const matchesParentBook = matchesAnyKeyPrefix(
        ...(bookId === null ? [] : [bookKeys.detail(bookId)]),
      );
      void queryClient.invalidateQueries({
        predicate: (query) => matchesNotesKey(query) || matchesParentBook(query),
      });
      return;
    }
    case "quote":
      void (bookId === null
        ? queryClient.invalidateQueries({ queryKey: quoteKeys.root })
        : quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "created" }));
      return;
    case "series":
      void bookChangeEffects.booksChanged(queryClient, { changes: ["seriesChanged"] });
      return;
    case "timeline":
      void (bookId === null
        ? queryClient.invalidateQueries({ queryKey: timelineKeys.root })
        : invalidateTimelineLineQueries(queryClient, { bookId }));
      return;
    default:
      assertNever(item.entityType);
  }
}

function refreshTrash(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: trashKeys.root });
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
