"use client";

import type { ListBookView } from "@app/shared";

import { BookBulkActions } from "@/features/books/components/book-bulk-actions";
import { toKnownBook } from "@/features/books/model/known-book";

import { listBookSource, useSelectedListRemoval } from "../model/use-selected-list-removal";

export function ListBulkActions({
  books,
  listId,
}: {
  books: readonly ListBookView[];
  listId: string;
}) {
  const removeSelected = useSelectedListRemoval(listId);

  return (
    <BookBulkActions
      books={books.map(toKnownBook)}
      onRemoveFromList={removeSelected}
      source={listBookSource(listId)}
    />
  );
}
