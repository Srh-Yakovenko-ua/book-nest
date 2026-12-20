"use client";

import type { ListBookView } from "@app/shared";

import { BOOK_BULK_LIMITS, LIST_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { BookListDialog } from "@/features/books/components/book-list-dialog";

import {
  useBulkAddListBooksToLists,
  useBulkAddListBooksToQueue,
  useBulkSetListBooksFavorite,
} from "../api/use-list-bulk";
import { useListSelectionStore } from "../model/list-selection-store";
import { useListBookRemoval } from "../model/use-list-book-removal";
import { ListBulkBar } from "./list-bulk-bar";

const BULK_SELECTION_MAX = Math.min(BOOK_BULK_LIMITS.bookIdsMax, LIST_INPUT_LIMITS.bulkBookIdsMax);

type ListBulkActionsProps = {
  books: ListBookView[];
  listId: string;
};

export function ListBulkActions({ books, listId }: ListBulkActionsProps) {
  const t = useTranslations("lists.details.toast");
  const tSelection = useTranslations("lists.details.selection");
  const clearSelection = useListSelectionStore((state) => state.clear);
  const deselect = useListSelectionStore((state) => state.deselect);
  const exitSelection = useListSelectionStore((state) => state.exitSelection);
  const selectAll = useListSelectionStore((state) => state.selectAll);
  const selectedIds = useListSelectionStore((state) => state.selectedIds);
  const [listDialogOpen, setListDialogOpen] = useState(false);

  const addToLists = useBulkAddListBooksToLists(listId);
  const addToQueue = useBulkAddListBooksToQueue(listId);
  const removal = useListBookRemoval(listId);
  const setFavorite = useBulkSetListBooksFavorite(listId);

  const loadedIds = books.map((book) => book.id);
  const selectedBookIds = loadedIds.filter((id) => selectedIds.has(id));
  const isPending =
    addToLists.isPending || addToQueue.isPending || removal.isPending || setFavorite.isPending;

  if (selectedBookIds.length === 0) return null;

  function reportError() {
    toast.error(t("error"));
  }

  function handleAddToQueue() {
    addToQueue.mutate(selectedBookIds, {
      onError: reportError,
      onSuccess: (result) => {
        toast.success(tSelection("addedToQueue", { count: result.affected }));
        exitSelection();
      },
    });
  }

  function handleFavorite(isFavorite: boolean) {
    setFavorite.mutate(
      { bookIds: selectedBookIds, isFavorite },
      {
        onError: reportError,
        onSuccess: (result) => {
          toast.success(
            isFavorite
              ? tSelection("favoriteDone", { count: result.affected })
              : tSelection("unfavoriteDone", { count: result.affected }),
          );
          exitSelection();
        },
      },
    );
  }

  async function handleRemove() {
    const requestedIds = [...selectedBookIds];
    const settlement = await removal.remove({ bookIds: requestedIds });
    if (settlement.kind === "settled") deselect(settlement.resolvedIds);
  }

  return (
    <>
      <ListBulkBar
        isPending={isPending}
        loadedCount={loadedIds.length}
        onAddFavorite={() => handleFavorite(true)}
        onAddToList={() => setListDialogOpen(true)}
        onAddToQueue={handleAddToQueue}
        onClear={clearSelection}
        onRemoveFavorite={() => handleFavorite(false)}
        onRemoveFromList={() => void handleRemove()}
        onSelectAll={() => selectAll(loadedIds.slice(0, BULK_SELECTION_MAX))}
        selectedCount={selectedBookIds.length}
        selectionLimit={BULK_SELECTION_MAX}
      />

      <BookListDialog
        bookCount={selectedBookIds.length}
        onConfirm={async ({ listIds, newLists }) => {
          const result = await addToLists.mutateAsync({
            bookIds: selectedBookIds,
            listIds,
            newLists,
          });
          toast.success(tSelection("addedToList", { count: result.affected }));
          exitSelection();
        }}
        onOpenChange={setListDialogOpen}
        open={listDialogOpen}
      />
    </>
  );
}
