"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { BulkBarAction } from "@/components/bulk-selection/bulk-action-bar";
import type { SelectionCandidates } from "@/components/bulk-selection/selection-scope";

import { BulkActionBar, SelectionAnnouncement } from "@/components/bulk-selection/bulk-action-bar";
import { useSelection, useSelectionContext } from "@/components/bulk-selection/selection-context";
import {
  captureCandidates,
  hasOutsideCandidates,
  SelectionScopeDialog,
} from "@/components/bulk-selection/selection-scope";
import { useBulkOperation } from "@/components/bulk-selection/use-bulk-operation";
import { assertNever } from "@/lib/assert-never";

import type { BookBulkSource } from "../hooks/use-book-bulk-operations";
import type { KnownBook } from "../model/known-book";

import { useBookBulkOperations } from "../hooks/use-book-bulk-operations";
import { BookListDialog } from "./book-list-dialog";
import { BookReadingStatusDialog } from "./book-reading-status-dialog";
import { BookOperationResult, BookSelectionReview } from "./book-selection-items";
import { BookTagsDialog } from "./book-tags-dialog";
import { BulkOwnershipStatusDialog } from "./bulk-ownership-status-dialog";
import { DeleteBooksDialog } from "./delete-books-dialog";

type BookBulkActionsProps<Page> = {
  books: readonly KnownBook[];
  onRemoveFromList?: ListRemoval;
  source: BookBulkSource<Page>;
};

type BulkDialog =
  | { bookIds: readonly string[]; kind: "delete" }
  | {
      candidates: SelectionCandidates;
      kind: "scope";
      onConfirm: (ids: readonly string[]) => void;
      title: string;
    }
  | { candidates: SelectionCandidates; kind: BulkFormKind }
  | { kind: "review" };

type BulkFormKind = "lists" | "ownership" | "reading" | "tags";

type ListRemoval = (
  operation: ReturnType<typeof useBulkOperation>,
  bookIds: readonly string[],
) => void;

export function BookBulkActions<Page>({
  books,
  onRemoveFromList,
  source,
}: BookBulkActionsProps<Page>) {
  const t = useTranslations("books.library.bulk");
  const { store, unit } = useSelectionContext();
  const hasSelection = useSelection((state) => state.selected.size > 0);
  const operation = useBulkOperation(store);
  const run = useBookBulkOperations({ operation, source });
  const [dialog, setDialog] = useState<Nullable<BulkDialog>>(null);
  const knownBooks = new Map(books.map((book) => [book.id, book]));

  function openForm(kind: BulkFormKind) {
    setDialog({ candidates: captureCandidates(store.getState(), unit), kind });
  }

  function runNow(title: string, onConfirm: (ids: readonly string[]) => void) {
    const candidates = captureCandidates(store.getState(), unit);
    if (!hasOutsideCandidates(candidates)) {
      onConfirm(candidates.allIds);
      return;
    }
    setDialog({ candidates, kind: "scope", onConfirm, title });
  }

  const sharedActions: BulkBarAction[] = [
    {
      icon: "list",
      id: "lists",
      inlineFrom: "compact",
      label: t("addToList"),
      onSelect: () => openForm("lists"),
      tone: "primary",
    },
    {
      icon: "bookmark",
      id: "queue",
      inlineFrom: "medium",
      label: t("addToQueue"),
      onSelect: () => runNow(t("addToQueue"), run.addToQueue),
    },
  ];
  const favoriteActions: BulkBarAction[] = [
    {
      icon: "heart-fill",
      id: "favorite",
      inlineFrom: "never",
      label: t("addFavorite"),
      onSelect: () => runNow(t("addFavorite"), (ids) => run.setFavorite(ids, true)),
    },
    {
      icon: "heart",
      id: "unfavorite",
      inlineFrom: "never",
      label: t("removeFavorite"),
      onSelect: () => runNow(t("removeFavorite"), (ids) => run.setFavorite(ids, false)),
    },
  ];
  const libraryActions: BulkBarAction[] = [
    ...sharedActions,
    {
      icon: "swap",
      id: "reading",
      inlineFrom: "wide",
      label: t("changeReadingStatus"),
      onSelect: () => openForm("reading"),
    },
    {
      icon: "package",
      id: "ownership",
      inlineFrom: "never",
      label: t("changeOwnership"),
      onSelect: () => openForm("ownership"),
    },
    {
      icon: "tag",
      id: "tags",
      inlineFrom: "never",
      label: t("addTags"),
      onSelect: () => openForm("tags"),
    },
    ...favoriteActions,
    {
      icon: "trash",
      id: "delete",
      inlineFrom: "never",
      label: t("delete"),
      onSelect: () => runNow(t("delete"), (bookIds) => setDialog({ bookIds, kind: "delete" })),
      tone: "destructive",
    },
  ];
  const actions =
    onRemoveFromList === undefined
      ? libraryActions
      : [
          ...sharedActions,
          ...favoriteActions,
          {
            icon: "x-circle",
            id: "unlink",
            inlineFrom: "never",
            label: t("removeFromList"),
            onSelect: () => runNow(t("removeFromList"), (ids) => onRemoveFromList(operation, ids)),
            tone: "destructive",
          } satisfies BulkBarAction,
        ];

  function closeDialog() {
    setDialog(null);
  }

  function renderDialog() {
    if (dialog === null) return null;
    switch (dialog.kind) {
      case "delete":
        return (
          <DeleteBooksDialog
            bookIds={dialog.bookIds}
            knownBooks={knownBooks}
            onClose={closeDialog}
            onConfirm={run.deleteBooks}
          />
        );
      case "lists":
        return (
          <BookListDialog
            candidates={dialog.candidates}
            onClose={closeDialog}
            onConfirm={run.addToLists}
          />
        );
      case "ownership":
        return (
          <BulkOwnershipStatusDialog
            candidates={dialog.candidates}
            onClose={closeDialog}
            onConfirm={run.changeOwnership}
          />
        );
      case "reading":
        return (
          <BookReadingStatusDialog
            candidates={dialog.candidates}
            onClose={closeDialog}
            onConfirm={run.changeReadingStatus}
          />
        );
      case "review":
        return <BookSelectionReview knownBooks={knownBooks} onClose={closeDialog} />;
      case "scope":
        return (
          <SelectionScopeDialog
            candidates={dialog.candidates}
            onClose={closeDialog}
            onConfirm={dialog.onConfirm}
            title={dialog.title}
          />
        );
      case "tags":
        return (
          <BookTagsDialog
            candidates={dialog.candidates}
            onClose={closeDialog}
            onConfirm={run.addTags}
          />
        );
      default:
        return assertNever(dialog);
    }
  }

  return (
    <>
      <SelectionAnnouncement />
      {hasSelection ? (
        <BulkActionBar
          actions={actions}
          isPending={operation.isPending}
          onReview={() => setDialog({ kind: "review" })}
        />
      ) : null}
      {renderDialog()}
      <BookOperationResult knownBooks={knownBooks} operation={operation} />
    </>
  );
}
