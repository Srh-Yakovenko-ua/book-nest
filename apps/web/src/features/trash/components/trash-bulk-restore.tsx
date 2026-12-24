"use client";

import type { Nullable, TrashItemView } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";
import type { SelectionItemView } from "@/components/bulk-selection/selection-item";
import type { SelectionCandidates } from "@/components/bulk-selection/selection-scope";

import { BulkActionBar, SelectionAnnouncement } from "@/components/bulk-selection/bulk-action-bar";
import { BulkOperationResultDialog } from "@/components/bulk-selection/bulk-operation-result";
import { settledIds } from "@/components/bulk-selection/operation-model";
import { useSelection, useSelectionContext } from "@/components/bulk-selection/selection-context";
import { SelectionReviewDialog } from "@/components/bulk-selection/selection-review-dialog";
import { captureCandidates } from "@/components/bulk-selection/selection-scope";
import { useBulkOperation } from "@/components/bulk-selection/use-bulk-operation";
import { usePruneUnavailable } from "@/components/bulk-selection/use-prune-unavailable";
import { useRestoreBooks } from "@/features/books";
import { bookChangeEffects } from "@/features/books/api/book-change-effects";

import type { DeletedVersions } from "../model/book-restore";
import type { RestoreConfirmation } from "./restore-books-dialog";

import { fetchBookRestorePreview, useBookRestorePreview } from "../api/use-book-restore-preview";
import {
  RESTORE_SKIP_REASON,
  restoreReadBack,
  restoreReceipts,
  restoreTitles,
} from "../model/book-restore";
import { RestoreBooksDialog } from "./restore-books-dialog";

type RestoreDialog =
  | { candidates: SelectionCandidates; kind: "restore"; versions: DeletedVersions }
  | { kind: "review" };

export function TrashBulkRestore({ books }: { books: readonly TrashItemView[] }) {
  const t = useTranslations("trash.bulkRestore");
  const { store, unit } = useSelectionContext();
  const hasSelection = useSelection((state) => state.selected.size > 0);
  const operation = useBulkOperation(store);
  const queryClient = useQueryClient();
  const restoreBooks = useRestoreBooks();
  const reasonOf = useRestoreReasonLabel();
  const loadedItemOf = useLoadedBookReader(books);
  const [dialog, setDialog] = useState<Nullable<RestoreDialog>>(null);
  const [checkedTitles, setCheckedTitles] = useState<ReadonlyMap<string, string>>(new Map());

  async function restore({
    bookIds,
    confirmation: { excluded, titles },
    versions,
  }: {
    bookIds: readonly string[];
    confirmation: RestoreConfirmation;
    versions: DeletedVersions;
  }): Promise<boolean> {
    setCheckedTitles(titles);
    const run = await operation.run({
      excluded,
      hasForm: true,
      ids: bookIds,
      readBack: async (ids) => {
        const receipts = restoreReceipts({ bookIds: ids, versions });
        const settled = restoreReadBack((await fetchBookRestorePreview(receipts)).items);
        if (settledIds(settled).length > 0) {
          void bookChangeEffects.booksChanged(queryClient, { changes: ["restored"] });
        }
        return settled;
      },
      retry: (ids) =>
        setDialog({
          candidates: { allIds: ids, loadedIds: ids, unit },
          kind: "restore",
          versions,
        }),
      success: (count) => t("restored", { count }),
      title: t("title"),
      write: async (ids) => ({
        items: await restoreBooks.mutateAsync(restoreReceipts({ bookIds: ids, versions })),
      }),
    });
    return run !== null && !run.isRejected;
  }

  function closeDialog() {
    setDialog(null);
  }

  return (
    <>
      <SelectionAnnouncement />
      {hasSelection ? (
        <BulkActionBar
          actions={[
            {
              icon: "refresh",
              id: "restore",
              inlineFrom: "compact",
              label: t("title"),
              onSelect: () => {
                const state = store.getState();
                setDialog({
                  candidates: captureCandidates(state, unit),
                  kind: "restore",
                  versions: state.selected,
                });
              },
              tone: "primary",
            },
          ]}
          isPending={operation.isPending}
          onReview={() => setDialog({ kind: "review" })}
        />
      ) : null}
      {dialog?.kind === "restore" ? (
        <RestoreBooksDialog
          candidates={dialog.candidates}
          onClose={closeDialog}
          onConfirm={(bookIds, confirmation) =>
            restore({ bookIds, confirmation, versions: dialog.versions })
          }
          versions={dialog.versions}
        />
      ) : null}
      {dialog?.kind === "review" ? (
        <TrashSelectionReview loadedItemOf={loadedItemOf} onClose={closeDialog} />
      ) : null}
      <BulkOperationResultDialog
        itemOf={(id) => {
          const title = checkedTitles.get(id);
          return (
            loadedItemOf(id) ??
            (title === undefined ? { kind: "restricted" } : { kind: "ready", title })
          );
        }}
        operation={operation}
        reasonOf={reasonOf}
      />
    </>
  );
}

function TrashSelectionReview({
  loadedItemOf,
  onClose,
}: {
  loadedItemOf: (id: string) => SelectionItemView | undefined;
  onClose: () => void;
}) {
  const { store } = useSelectionContext();
  const [outsideReceipts] = useState(() => {
    const { selected } = store.getState();
    return restoreReceipts({
      bookIds: [...selected.keys()].filter((id) => loadedItemOf(id) === undefined),
      versions: selected,
    });
  });
  const preview = useBookRestorePreview({ receipts: outsideReceipts });
  const titles = restoreTitles(preview.data?.items ?? []);

  usePruneUnavailable(
    (preview.data?.items ?? []).flatMap(({ bookId, status }) =>
      status === "unavailable" ? [bookId] : [],
    ),
  );

  function itemOf(id: string): SelectionItemView {
    const loaded = loadedItemOf(id);
    if (loaded !== undefined) return loaded;
    const title = titles.get(id);
    if (title !== undefined) return { kind: "ready", title };
    return preview.isFetching ? { kind: "checking" } : { kind: "restricted" };
  }

  return (
    <SelectionReviewDialog
      itemOf={itemOf}
      onClose={onClose}
      onLoadMore={preview.isError && !preview.isFetching ? () => void preview.refetch() : undefined}
    />
  );
}

function useLoadedBookReader(books: readonly TrashItemView[]) {
  const t = useTranslations("trash.types");
  const bookById = new Map(books.map((book) => [book.id, book]));

  return (id: string): SelectionItemView | undefined => {
    const book = bookById.get(id);
    if (book === undefined) return undefined;
    return {
      kind: "ready",
      subtitle: book.context ?? undefined,
      title: book.title ?? t("book"),
    };
  };
}

function useRestoreReasonLabel() {
  const t = useTranslations("trash");
  const tResult = useTranslations("common.bulkSelection.result");

  return ({ outcome, reason }: BulkItemResult): string | undefined => {
    if (reason === RESTORE_SKIP_REASON.changedRecord) return t("bulkRestore.stale");
    if (reason === RESTORE_SKIP_REASON.seriesSlot) return t("rowFailure.conflict.seriesSlot");
    return outcome === "skipped" ? tResult("actionUnavailable") : undefined;
  };
}
