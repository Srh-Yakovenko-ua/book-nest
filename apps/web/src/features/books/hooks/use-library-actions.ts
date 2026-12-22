"use client";

import type { BulkActionResult, Nullable } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useWriteFailureToast } from "@/hooks/use-write-failure-toast";
import { useRouter } from "@/i18n/navigation";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { LibraryBooksPage } from "../api/use-books";
import type { LibraryActions } from "../model/book-card-actions";
import type { BookDeleteConsent, BulkDeleteOutcome } from "../model/book-delete";
import type { IsAsRequested } from "../model/bulk-result";

import { bookKeys } from "../api/book-keys";
import { findBooksAsRequested } from "../api/find-books-as-requested";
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
import { bulkAsRequested } from "../model/bulk-result";
import { useLibrarySelectionStore } from "../model/selection-store";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { useBulkWrite } from "./use-bulk-write";
import { useDeletedBooksFeedback } from "./use-deleted-books-feedback";

type BulkRun = {
  bookIds: readonly string[];
  isAsRequested: IsAsRequested;
  run: (bookIds: readonly string[]) => Promise<BulkActionResult>;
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
  const queryClient = useQueryClient();

  const toggleFavorite = useToggleFavorite();
  const showWriteFailure = useWriteFailureToast();
  const setFavorite = useBulkSetFavorite();
  const changeReadingStatus = useBulkReadingStatus();
  const changeOwnership = useBulkOwnershipStatus();
  const addToList = useBulkAddToList();
  const addTags = useBulkAddTags();
  const addToQueue = useBulkAddToReadingQueue();
  const removeFromQueue = useRemoveFromQueueWithUndo();
  const deleteBooks = useBulkDeleteBooks();
  const runBulkWrite = useBulkWrite();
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

  function announceFavoriteToggled({ toggle, write }: { toggle: FavoriteToggle; write: unknown }) {
    if (onFavoriteToggled !== undefined) {
      onFavoriteToggled(toggle);
      return;
    }
    linkSavedToast({
      toastId: toast.success(
        toggle.isFavorite ? t("toast.favoriteAdded") : t("toast.favoriteRemoved"),
      ),
      write,
    });
  }

  function announceCount({
    result,
    success,
    total,
  }: {
    result: BulkActionResult;
    success: BulkRun["success"];
    total: number;
  }) {
    const outcome = bulkActionOutcome({ requested: total, result });
    switch (outcome) {
      case "all":
        linkSavedToast({ toastId: toast.success(success(result.affected)), write: result });
        return;
      case "none":
        toast.info(tResult("none"));
        return;
      case "partial":
        toast.warning(tResult("partial", { affected: result.affected, total }));
        return;
      default:
        assertNever(outcome);
    }
  }

  async function runBulk(bulk: BulkRun): Promise<BulkActionResult> {
    const { bookIds, isAsRequested, run, success } = bulk;
    const release = holdBooks(bookIds);
    if (release === null) throw new Error("Another change to these books is still running");
    const total = new Set(bookIds).size;
    return runBulkWrite({
      announceCount: (result) => announceCount({ result, success, total }),
      bookIds,
      deselect: useLibrarySelectionStore.getState().deselect,
      findAsRequested: (requestedIds) =>
        findBooksAsRequested({
          bookIds: requestedIds,
          booksOf: (page: LibraryBooksPage) => page.items,
          isAsRequested,
          queryClient,
          queryKey: bookKeys.lists,
        }),
      retry: (failedIds) => runBulk({ ...bulk, bookIds: failedIds }),
      success,
      write: () => run(bookIds),
    }).finally(release);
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
        isAsRequested: bulkAsRequested.tagged(input.tags),
        run: (bookIds) => addTags.mutateAsync({ ...input, bookIds }),
        success: (count) => tResult("tagsAdded", { count }),
      }),
    onAddToList: (input) =>
      runBulk({
        bookIds: input.bookIds,
        isAsRequested: bulkAsRequested.listed(input),
        run: (bookIds) => addToList.mutateAsync({ ...input, bookIds }),
        success: (count) => tResult("addedToList", { count }),
      }),
    onAddToQueue: (bookIds) =>
      runBulk({
        bookIds,
        isAsRequested: bulkAsRequested.queued,
        run: (requestedIds) => addToQueue.mutateAsync(requestedIds),
        success: (count) => tResult("queueAdded", { count }),
      }),
    onChangeOwnership: (input) =>
      runBulk({
        bookIds: input.bookIds,
        isAsRequested: bulkAsRequested.ownership(input.ownershipStatus),
        run: (bookIds) => changeOwnership.mutateAsync({ ...input, bookIds }),
        success: (count) => tResult("ownershipChanged", { count }),
      }),
    onChangeReadingStatus: (input) =>
      runBulk({
        bookIds: input.bookIds,
        isAsRequested: bulkAsRequested.readingStatus(input.readingStatus),
        run: (bookIds) => changeReadingStatus.mutateAsync({ ...input, bookIds }),
        success: (count) => tResult("readingStatusChanged", { count }),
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
        isAsRequested: bulkAsRequested.favorite(input.isFavorite),
        run: (bookIds) => setFavorite.mutateAsync({ ...input, bookIds }),
        success: (count) =>
          input.isFavorite
            ? tResult("favoriteAdded", { count })
            : tResult("favoriteRemoved", { count }),
      }),
    onToggleFavorite: ({ id, isFavorite }) => {
      if (toggleFavorite.isBookPending(id)) return;
      const release = holdBooks([id]);
      if (release === null) return;
      void toggleFavorite
        .mutateAsync({ id, isFavorite })
        .then(
          (updated) => announceFavoriteToggled({ toggle: { id, isFavorite }, write: updated }),
          (error: unknown) => showWriteFailure({ error, rejected: t("toast.error") }),
        )
        .finally(release);
    },
  };
}
