"use client";

import type { CustomListDetail, RemoveBooksFromListResult } from "@app/shared";

import { useTranslations } from "next-intl";

import type { BulkOperation } from "@/components/bulk-selection/use-bulk-operation";

import { BULK_WRITE } from "@/features/books/api/book-write-conflicts";
import { useBookReadBack } from "@/features/books/hooks/use-book-bulk-operations";
import { outcomeOfListRemoval } from "@/features/books/model/book-bulk-outcomes";
import { bulkAsRequested } from "@/features/books/model/bulk-result";
import { captureFeedbackSession, reserveTransientRecovery } from "@/lib/recovery-feedback";

import { listKeys } from "../api/list-keys";
import { useRemoveBooksFromList } from "../api/use-list-membership";
import { useListRemovalFeedback } from "./use-list-removal-feedback";

export function listBookSource(listId: string) {
  return {
    booksOf: (page: CustomListDetail) => page.books.items,
    queryKey: listKeys.detail(listId),
    sourceListId: listId,
  };
}

export function useSelectedListRemoval(listId: string) {
  const t = useTranslations("books.library.bulk");
  const tRemoval = useTranslations("lists.details.removal");
  const removeBooks = useRemoveBooksFromList(listId, { meta: BULK_WRITE });
  const feedback = useListRemovalFeedback(listId);
  const readBackOf = useBookReadBack(listBookSource(listId));

  async function remove(operation: BulkOperation, bookIds: readonly string[]) {
    const reservation = reserveTransientRecovery(captureFeedbackSession());
    if (reservation === null) {
      feedback.announceCapacityReached();
      return;
    }
    const written: { result?: RemoveBooksFromListResult } = {};
    try {
      await operation.run({
        announce: (items, session) => {
          if (written.result === undefined) return false;
          if (items.some(({ outcome }) => outcome === "unknown")) return false;
          feedback.announceRemoval({
            report: { requestedIds: bookIds, result: written.result },
            reservation,
            session,
          });
          return true;
        },
        ids: bookIds,
        readBack: readBackOf({
          change: "listed",
          isAsRequested: bulkAsRequested.unlisted(listId),
          missingOutcome: "already",
        }),
        retry: (ids) => void remove(operation, ids),
        success: (count) => tRemoval("removed", { count }),
        title: t("removeFromList"),
        write: async (ids) => {
          written.result = await removeBooks.mutateAsync([...ids]);
          return outcomeOfListRemoval(written.result);
        },
      });
    } finally {
      reservation.release();
    }
  }

  return (operation: BulkOperation, bookIds: readonly string[]) => void remove(operation, bookIds);
}
