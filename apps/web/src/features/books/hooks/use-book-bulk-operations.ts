"use client";

import type { BookView, BulkOwnershipTarget, ReadingStatus } from "@app/shared";
import type { QueryKey } from "@tanstack/react-query";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { BulkOperation } from "@/components/bulk-selection/use-bulk-operation";

import { settledIds } from "@/components/bulk-selection/operation-model";

import type { BookChange } from "../api/book-change-families";
import type { BookDeleteConsent, BulkDeleteOutcome, BulkDeleteReport } from "../model/book-delete";
import type { ListDraft } from "../model/book-organization-fields";
import type { IsAsRequested } from "../model/bulk-result";
import type { StatusTargetConfirmation } from "./use-status-target";

import { bookChangeEffects } from "../api/book-change-effects";
import { readBackBooks } from "../api/find-books-as-requested";
import { EXACT_READS } from "../api/read-books-exactly";
import {
  useBulkAddTags,
  useBulkAddToList,
  useBulkAddToReadingQueue,
  useBulkDeleteBooks,
  useBulkOwnershipStatus,
  useBulkReadingStatus,
  useBulkSetFavorite,
} from "../api/use-book-actions";
import {
  deletePreviewExclusions,
  outcomeOfDelete,
  outcomeOfWrite,
} from "../model/book-bulk-outcomes";
import { bulkDeleteReport } from "../model/book-delete";
import { bulkAsRequested } from "../model/bulk-result";
import { useDeletedBooksFeedback } from "./use-deleted-books-feedback";

export type BookBulkSource<Page = never> = {
  booksOf: (page: Page) => readonly BookView[];
  queryKey: QueryKey;
  sourceListId?: string;
};

export function useBookBulkOperations<Page>({
  operation,
  source,
}: {
  operation: BulkOperation;
  source: BookBulkSource<Page>;
}) {
  const t = useTranslations("books.library.bulk");
  const tResult = useTranslations("books.library.bulkResult");
  const readBackOf = useBookReadBack(source);
  const { sourceListId } = source;

  const setFavorite = useBulkSetFavorite();
  const changeReadingStatus = useBulkReadingStatus();
  const changeOwnership = useBulkOwnershipStatus();
  const addToList = useBulkAddToList();
  const addTags = useBulkAddTags();
  const addToQueue = useBulkAddToReadingQueue();
  const deleteBooks = useBulkDeleteBooks();
  const { announceBooksDeleted } = useDeletedBooksFeedback();

  async function closesForm(run: ReturnType<BulkOperation["run"]>): Promise<boolean> {
    const result = await run;
    return result !== null && !result.isRejected;
  }

  return {
    addTags: (ids: readonly string[], tags: string[]) =>
      closesForm(
        operation.run({
          ids,
          readBack: readBackOf({ change: "tagged", isAsRequested: bulkAsRequested.tagged(tags) }),
          success: (count) => tResult("tagsAdded", { count }),
          title: t("addTags"),
          write: async (bookIds) => outcomeOfWrite(await addTags.mutateAsync({ bookIds, tags })),
        }),
      ),
    addToLists: (ids: readonly string[], input: { listIds: string[]; newLists: ListDraft[] }) =>
      closesForm(
        operation.run({
          ids,
          readBack: readBackOf({ change: "listed", isAsRequested: bulkAsRequested.listed(input) }),
          success: (count) => tResult("addedToList", { count }),
          title: t("addToList"),
          write: async (bookIds) =>
            outcomeOfWrite(await addToList.mutateAsync({ bookIds, sourceListId, ...input })),
        }),
      ),
    addToQueue: (ids: readonly string[]) =>
      void operation.run({
        ids,
        readBack: readBackOf({ change: "queueChanged", isAsRequested: bulkAsRequested.queued }),
        success: (count) => tResult("queueAdded", { count }),
        title: t("addToQueue"),
        write: async (bookIds) =>
          outcomeOfWrite(await addToQueue.mutateAsync({ bookIds, sourceListId })),
      }),
    changeOwnership: (
      ids: readonly string[],
      { excluded, target }: StatusTargetConfirmation<BulkOwnershipTarget>,
    ) =>
      closesForm(
        operation.run({
          excluded,
          ids,
          readBack: readBackOf({
            change: "statusChanged",
            isAsRequested: bulkAsRequested.ownership(target),
          }),
          success: (count) => tResult("ownershipChanged", { count }),
          title: t("changeOwnership"),
          write: async (bookIds) =>
            outcomeOfWrite(await changeOwnership.mutateAsync({ bookIds, ownershipStatus: target })),
        }),
      ),
    changeReadingStatus: (
      ids: readonly string[],
      { excluded, target }: StatusTargetConfirmation<ReadingStatus>,
    ) =>
      closesForm(
        operation.run({
          excluded,
          ids,
          readBack: readBackOf({
            change: "readingChanged",
            isAsRequested: bulkAsRequested.readingStatus(target),
          }),
          success: (count) => tResult("readingStatusChanged", { count }),
          title: t("changeReadingStatus"),
          write: async (bookIds) =>
            outcomeOfWrite(
              await changeReadingStatus.mutateAsync({ bookIds, readingStatus: target }),
            ),
        }),
      ),
    deleteBooks: async (consent: BookDeleteConsent): Promise<BulkDeleteOutcome> => {
      const written: { report?: BulkDeleteReport } = {};
      const run = await operation.run({
        announce: (_items, session) => {
          if (written.report === undefined) return false;
          announceBooksDeleted({ report: written.report, session });
          return true;
        },
        excluded: deletePreviewExclusions(consent.preview),
        ids: consent.preview.map(({ bookId }) => bookId),
        isRejectionInline: true,
        readBack: readBackOf({
          change: "removed",
          isAsRequested: neverAsRequested,
          missingOutcome: "already",
        }),
        success: (count) => t("movedToTrash", { count }),
        title: t("delete"),
        write: async (bookIds) => {
          const result = await deleteBooks.mutateAsync(bookIds);
          written.report = bulkDeleteReport({ consent, result });
          return outcomeOfDelete(result);
        },
      });
      return run === null || run.isRejected ? "rejected" : "settled";
    },
    setFavorite: (ids: readonly string[], isFavorite: boolean) =>
      void operation.run({
        ids,
        readBack: readBackOf({
          change: "favorited",
          isAsRequested: bulkAsRequested.favorite(isFavorite),
        }),
        success: (count) => tResult(isFavorite ? "favoriteAdded" : "favoriteRemoved", { count }),
        title: t(isFavorite ? "addFavorite" : "removeFavorite"),
        write: async (bookIds) =>
          outcomeOfWrite(await setFavorite.mutateAsync({ bookIds, isFavorite, sourceListId })),
      }),
  };
}

export function useBookReadBack<Page>({ booksOf, queryKey }: BookBulkSource<Page>) {
  const queryClient = useQueryClient();

  return ({
    change,
    isAsRequested,
    missingOutcome = "unavailable",
  }: {
    change: BookChange;
    isAsRequested: IsAsRequested;
    missingOutcome?: "already" | "unavailable";
  }) => {
    const round = { start: 0 };
    return async (ids: readonly string[]): Promise<readonly BulkItemResult[]> => {
      const start = round.start % ids.length;
      round.start = start + EXACT_READS.roundMax;
      const read = await readBackBooks({
        bookIds: [...ids.slice(start), ...ids.slice(0, start)],
        booksOf,
        isAsRequested,
        missingOutcome,
        queryClient,
        queryKey,
      });
      if (settledIds(read).length > 0) {
        void bookChangeEffects.booksChanged(queryClient, { changes: [change] });
      }
      return read;
    };
  };
}

function neverAsRequested(): boolean {
  return false;
}
