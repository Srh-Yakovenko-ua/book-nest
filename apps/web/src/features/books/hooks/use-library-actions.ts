"use client";

import type { BulkActionResult } from "@app/shared";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { ApiError } from "@/lib/http-client";

import type { LibraryActions } from "../model/book-card-actions";

import {
  useBulkAddTags,
  useBulkAddToList,
  useBulkAddToReadingQueue,
  useBulkDeleteBooks,
  useBulkOwnershipStatus,
  useBulkReadingStatus,
  useBulkSetFavorite,
  useToggleFavorite,
} from "../api/use-book-actions";
import { bulkActionOutcome } from "../model/book-card-actions";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";

type BulkFeedback = {
  partial: (counts: { affected: number; total: number }) => string;
  success: (count: number) => string;
};

export function useLibraryActions(): LibraryActions {
  const t = useTranslations("books.library");
  const tResult = useTranslations("books.library.bulkResult");
  const router = useRouter();

  const toggleFavorite = useToggleFavorite();
  const setFavorite = useBulkSetFavorite();
  const changeReadingStatus = useBulkReadingStatus();
  const changeOwnership = useBulkOwnershipStatus();
  const addToList = useBulkAddToList();
  const addTags = useBulkAddTags();
  const addToQueue = useBulkAddToReadingQueue();
  const removeFromQueue = useRemoveFromQueueWithUndo();
  const deleteBooks = useBulkDeleteBooks();

  const changedFeedback = (success: (count: number) => string): BulkFeedback => ({
    partial: (counts) => tResult("partial", counts),
    success,
  });

  async function runBulk({
    bookIds,
    feedback,
    run,
  }: {
    bookIds: readonly string[];
    feedback: BulkFeedback;
    run: () => Promise<BulkActionResult>;
  }): Promise<BulkActionResult> {
    const result = await run().catch((error: unknown) => {
      toast.error(error instanceof ApiError ? tResult("rejected") : tResult("unknown"));
      throw error;
    });
    const total = new Set(bookIds).size;
    const outcome = bulkActionOutcome({ requested: total, result });
    switch (outcome) {
      case "all":
        toast.success(feedback.success(result.affected));
        return result;
      case "none":
        toast.info(tResult("none"));
        return result;
      case "partial":
        toast.warning(feedback.partial({ affected: result.affected, total }));
        return result;
      default:
        return assertNever(outcome);
    }
  }

  return {
    onAddTags: (input) =>
      runBulk({
        bookIds: input.bookIds,
        feedback: changedFeedback((count) => tResult("tagsAdded", { count })),
        run: () => addTags.mutateAsync(input),
      }),
    onAddToList: (input) =>
      runBulk({
        bookIds: input.bookIds,
        feedback: changedFeedback((count) => tResult("addedToList", { count })),
        run: () => addToList.mutateAsync(input),
      }),
    onAddToQueue: (bookIds) =>
      runBulk({
        bookIds,
        feedback: changedFeedback((count) => tResult("queueAdded", { count })),
        run: () => addToQueue.mutateAsync(bookIds),
      }),
    onChangeOwnership: (input) =>
      runBulk({
        bookIds: input.bookIds,
        feedback: changedFeedback((count) => tResult("ownershipChanged", { count })),
        run: () => changeOwnership.mutateAsync(input),
      }),
    onChangeReadingStatus: (input) =>
      runBulk({
        bookIds: input.bookIds,
        feedback: changedFeedback((count) => tResult("readingStatusChanged", { count })),
        run: () => changeReadingStatus.mutateAsync(input),
      }),
    onDelete: (bookIds) =>
      runBulk({
        bookIds,
        feedback: {
          partial: (counts) => tResult("partialDeleted", counts),
          success: (count) => t("toast.deleted", { count }),
        },
        run: () => deleteBooks.mutateAsync(bookIds),
      }),
    onEdit: (bookId) => router.push(`/books/${bookId}/edit`),
    onRemoveFromQueue: (id) => removeFromQueue.remove(id),
    onSetFavorite: (input) =>
      runBulk({
        bookIds: input.bookIds,
        feedback: changedFeedback((count) =>
          input.isFavorite
            ? tResult("favoriteAdded", { count })
            : tResult("favoriteRemoved", { count }),
        ),
        run: () => setFavorite.mutateAsync(input),
      }),
    onToggleFavorite: ({ id, isFavorite }) =>
      toggleFavorite.mutate(
        { id, isFavorite },
        {
          onError: () => toast.error(t("toast.error")),
          onSuccess: () =>
            toast.success(isFavorite ? t("toast.favoriteAdded") : t("toast.favoriteRemoved")),
        },
      ),
  };
}
