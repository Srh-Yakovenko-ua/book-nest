"use client";

import { useState } from "react";

import type { SelectionItemView } from "@/components/bulk-selection/selection-item";
import type { BulkOperation } from "@/components/bulk-selection/use-bulk-operation";

import { BookThumb } from "@/components/book-thumb";
import { BulkOperationResultDialog } from "@/components/bulk-selection/bulk-operation-result";
import { namedIds } from "@/components/bulk-selection/operation-model";
import { useSelectionContext } from "@/components/bulk-selection/selection-context";
import { SelectionReviewDialog } from "@/components/bulk-selection/selection-review-dialog";
import { usePruneUnavailable } from "@/components/bulk-selection/use-prune-unavailable";

import type { SelectedBooksRead } from "../api/use-selected-books";
import type { KnownBook } from "../model/known-book";

import { useSelectedBooks } from "../api/use-selected-books";
import { useBulkReasonLabel } from "../hooks/use-bulk-reason-label";
import { toKnownBook } from "../model/known-book";

type KnownBooks = ReadonlyMap<string, KnownBook>;

export function BookOperationResult({
  knownBooks,
  operation,
}: {
  knownBooks: KnownBooks;
  operation: BulkOperation;
}) {
  if (operation.state === null || !operation.isReviewOpen) return null;
  return <OpenBookOperationResult knownBooks={knownBooks} operation={operation} />;
}

export function BookSelectionReview({
  knownBooks,
  onClose,
}: {
  knownBooks: KnownBooks;
  onClose: () => void;
}) {
  const { store } = useSelectionContext();
  const [unknownIds] = useState(() =>
    [...store.getState().selected.keys()].filter((id) => !knownBooks.has(id)),
  );
  const read = useSelectedBooks(unknownIds);
  usePruneUnavailable(read.missingIds);

  return (
    <SelectionReviewDialog
      itemOf={itemReader({ knownBooks, read })}
      onClose={onClose}
      onLoadMore={read.hasMore ? read.loadMore : undefined}
    />
  );
}

function itemReader({ knownBooks, read }: { knownBooks: KnownBooks; read: SelectedBooksRead }) {
  return (id: string): SelectionItemView => {
    const readBook = read.books.get(id);
    const book = knownBooks.get(id) ?? (readBook === undefined ? undefined : toKnownBook(readBook));
    if (book !== undefined) {
      return {
        kind: "ready",
        subtitle: book.authors.join(", "),
        thumb: <BookThumb book={{ cover: book.coverMedia, id: book.id, title: book.title }} />,
        title: book.title,
      };
    }
    if (read.missingIds.includes(id) || read.failedIds.has(id)) return { kind: "restricted" };
    return { kind: "checking" };
  };
}

function OpenBookOperationResult({
  knownBooks,
  operation,
}: {
  knownBooks: KnownBooks;
  operation: BulkOperation;
}) {
  const reasonOf = useBulkReasonLabel();
  const [unknownIds] = useState(() =>
    namedIds(operation.state?.items ?? []).filter((id) => !knownBooks.has(id)),
  );
  const read = useSelectedBooks(unknownIds);

  return (
    <BulkOperationResultDialog
      itemOf={itemReader({ knownBooks, read })}
      operation={operation}
      reasonOf={reasonOf}
    />
  );
}
