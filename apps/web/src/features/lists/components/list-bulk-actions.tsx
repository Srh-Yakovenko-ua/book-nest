"use client";

import type { BulkActionResult, CustomListDetail, ListBookView } from "@app/shared";

import { BOOK_BULK_LIMITS, LIST_INPUT_LIMITS } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import type { IsBulkApplied } from "@/features/books/model/bulk-result";

import { findAppliedBooks } from "@/features/books/api/find-applied-books";
import { BookListDialog } from "@/features/books/components/book-list-dialog";
import { useBulkWrite } from "@/features/books/hooks/use-bulk-write";
import { bulkActionOutcome } from "@/features/books/model/book-card-actions";
import { bulkApplied } from "@/features/books/model/bulk-result";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { focusWhenNothingFocused, isNothingFocused } from "@/lib/focus-on-mount";

import { listKeys } from "../api/list-keys";
import {
  useBulkAddListBooksToLists,
  useBulkAddListBooksToQueue,
  useBulkSetListBooksFavorite,
} from "../api/use-list-bulk";
import { useListSelectionStore } from "../model/list-selection-store";
import { useListBookRemoval } from "../model/use-list-book-removal";
import { ListBulkBar } from "./list-bulk-bar";

const BULK_SELECTION_MAX = Math.min(BOOK_BULK_LIMITS.bookIdsMax, LIST_INPUT_LIMITS.bulkBookIdsMax);

type BulkRun = {
  bookIds: readonly string[];
  isApplied: IsBulkApplied;
  run: (bookIds: string[]) => Promise<BulkActionResult>;
  success: (count: number) => string;
};

type ListBulkActionsProps = {
  books: ListBookView[];
  listId: string;
  onFocusBook: (index: number) => void;
};

export function ListBulkActions({ books, listId, onFocusBook }: ListBulkActionsProps) {
  const tSelection = useTranslations("lists.details.selection");
  const clearSelection = useListSelectionStore((state) => state.clear);
  const deselect = useListSelectionStore((state) => state.deselect);
  const exitSelection = useListSelectionStore((state) => state.exitSelection);
  const selectAll = useListSelectionStore((state) => state.selectAll);
  const selectedIds = useListSelectionStore((state) => state.selectedIds);
  const [isWriting, setIsWriting] = useState(false);
  const [listDialogOpen, setListDialogOpen] = useState(false);
  const barId = useId();
  const mountedRef = useMountedRef();
  const queryClient = useQueryClient();
  const runBulkWrite = useBulkWrite();

  const addToLists = useBulkAddListBooksToLists(listId);
  const addToQueue = useBulkAddListBooksToQueue();
  const removal = useListBookRemoval(listId);
  const setFavorite = useBulkSetListBooksFavorite(listId);

  const loadedIds = books.map((book) => book.id);
  const selectedBookIds = loadedIds.filter((id) => selectedIds.has(id));
  const firstSelectedIndex = loadedIds.findIndex((id) => selectedIds.has(id));
  const isPending = isWriting || removal.isPending;

  if (selectedBookIds.length === 0) return null;

  async function runBulk(bulk: BulkRun): Promise<void> {
    const { bookIds, isApplied, run, success } = bulk;
    setIsWriting(true);
    const result = await runBulkWrite({
      announceCount: ({ affected }) => toast.success(success(affected)),
      bookIds,
      deselect,
      findApplied: (requestedIds) =>
        findAppliedBooks({
          bookIds: requestedIds,
          booksOf: (page: CustomListDetail) => page.books.items,
          isApplied,
          queryClient,
          queryKey: listKeys.detail(listId),
        }),
      retry: (failedIds) => runBulk({ ...bulk, bookIds: failedIds }),
      success,
      write: () => run([...bookIds]),
    }).finally(() => {
      setIsWriting(false);
      focusWhenNothingFocused(document.getElementById(barId));
    });

    if (!mountedRef.current) return;
    const isCountOnly = result.items === undefined;
    if (isCountOnly || bulkActionOutcome({ requested: bookIds.length, result }) === "all") {
      exitSelection();
      requestAnimationFrame(() => {
        if (isNothingFocused()) onFocusBook(firstSelectedIndex);
      });
    }
  }

  function runNow(bulk: BulkRun) {
    void runBulk(bulk).catch(() => undefined);
  }

  function handleAddToQueue() {
    runNow({
      bookIds: selectedBookIds,
      isApplied: bulkApplied.queued,
      run: (bookIds) => addToQueue.mutateAsync(bookIds),
      success: (count) => tSelection("addedToQueue", { count }),
    });
  }

  function handleFavorite(isFavorite: boolean) {
    runNow({
      bookIds: selectedBookIds,
      isApplied: bulkApplied.favorite(isFavorite),
      run: (bookIds) => setFavorite.mutateAsync({ bookIds, isFavorite }),
      success: (count) =>
        isFavorite
          ? tSelection("favoriteDone", { count })
          : tSelection("unfavoriteDone", { count }),
    });
  }

  async function handleRemove() {
    const requestedIds = [...selectedBookIds];
    const settlement = await removal.remove({ bookIds: requestedIds });
    focusWhenNothingFocused(document.getElementById(barId));
    if (settlement.kind === "settled") deselect(settlement.resolvedIds);
  }

  return (
    <>
      <ListBulkBar
        id={barId}
        isPending={isPending}
        loadedCount={loadedIds.length}
        onAddFavorite={() => handleFavorite(true)}
        onAddToList={() => setListDialogOpen(true)}
        onAddToQueue={handleAddToQueue}
        onClear={clearSelection}
        onRemovedWhileFocused={() => onFocusBook(firstSelectedIndex)}
        onRemoveFavorite={() => handleFavorite(false)}
        onRemoveFromList={() => void handleRemove()}
        onSelectAll={() => selectAll(loadedIds.slice(0, BULK_SELECTION_MAX))}
        selectedCount={selectedBookIds.length}
        selectionLimit={BULK_SELECTION_MAX}
      />

      <BookListDialog
        bookCount={selectedBookIds.length}
        onConfirm={({ listIds, newLists }) =>
          runBulk({
            bookIds: selectedBookIds,
            isApplied: bulkApplied.listed({ listIds, newLists }),
            run: (bookIds) => addToLists.mutateAsync({ bookIds, listIds, newLists }),
            success: (count) => tSelection("addedToList", { count }),
          })
        }
        onOpenChange={setListDialogOpen}
        open={listDialogOpen}
      />
    </>
  );
}
