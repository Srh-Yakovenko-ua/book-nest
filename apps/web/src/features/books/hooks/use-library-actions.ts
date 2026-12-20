"use client";

import type { BulkActionResult, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useRouter } from "@/i18n/navigation";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { ApiError } from "@/lib/http-client";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { LibraryActions } from "../model/book-card-actions";
import type { BookDeleteConsent, BulkDeleteOutcome } from "../model/book-delete";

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
import { bulkDeleteReport } from "../model/book-delete";
import { useLibrarySelectionStore } from "../model/selection-store";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { useDeletedBooksFeedback } from "./use-deleted-books-feedback";

type BulkFeedback = {
  partial: (counts: { affected: number; total: number }) => string;
  success: (count: number) => string;
};

type FavoriteToggle = { id: string; isFavorite: boolean };

type LibraryActionsOptions = {
  onFavoriteToggled?: (toggle: FavoriteToggle) => void;
};

export function useLibraryActions({
  onFavoriteToggled,
}: LibraryActionsOptions = {}): LibraryActions {
  const t = useTranslations("books.library");
  const tResult = useTranslations("books.library.bulkResult");
  const tCommon = useTranslations("common");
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
  const { announceBooksDeleted } = useDeletedBooksFeedback();
  const heldBookIds = useRef(new Set<string>());
  const [pendingBookIds, setPendingBookIds] = useState<ReadonlySet<string>>(() => new Set());

  function holdBooks(bookIds: readonly string[]): Nullable<() => void> {
    const held = heldBookIds.current;
    const ids = [...new Set(bookIds)];
    if (ids.some((id) => held.has(id))) return null;
    for (const id of ids) held.add(id);
    setPendingBookIds(new Set(held));
    return () => {
      for (const id of ids) held.delete(id);
      setPendingBookIds(new Set(held));
    };
  }

  const announceFavoriteToggled =
    onFavoriteToggled ??
    (({ isFavorite }: FavoriteToggle) =>
      toast.success(isFavorite ? t("toast.favoriteAdded") : t("toast.favoriteRemoved")));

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
    const release = holdBooks(bookIds);
    if (release === null) throw new Error("Another change to these books is still running");
    const result = await run()
      .catch((error: unknown) => {
        toast.error(error instanceof ApiError ? tResult("rejected") : tResult("unknown"));
        throw error;
      })
      .finally(release);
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

  async function deleteConsented(consent: BookDeleteConsent): Promise<BulkDeleteOutcome> {
    const release = holdBooks(consent.eligibleIds);
    if (release === null) return "rejected";
    const session = captureFeedbackSession();
    try {
      const result = await deleteBooks.mutateAsync(consent.eligibleIds);
      if (!isFeedbackSessionCurrent(session)) return "settled";
      const report = bulkDeleteReport({ consent, result });
      useLibrarySelectionStore.getState().deselect(report.settledIds);
      announceBooksDeleted({ report, session });
      return "settled";
    } catch (error) {
      if (classifyMutationError(error).kind === "rejected") return "rejected";
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      return "unknown";
    } finally {
      release();
    }
  }

  return {
    isBookPending: (bookId) => pendingBookIds.has(bookId),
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
    onDelete: deleteConsented,
    onEdit: (bookId) => router.push(`/books/${bookId}/edit`),
    onRemoveFromQueue: async (target) => {
      const release = holdBooks([target.bookId]);
      if (release === null) return false;
      return removeFromQueue.remove(target).finally(release);
    },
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
    onToggleFavorite: ({ id, isFavorite }) => {
      const release = holdBooks([id]);
      if (release === null) return;
      void toggleFavorite
        .mutateAsync({ id, isFavorite })
        .then(
          () => announceFavoriteToggled({ id, isFavorite }),
          () => toast.error(t("toast.error")),
        )
        .finally(release);
    },
  };
}
