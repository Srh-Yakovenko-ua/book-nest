import type { BookView } from "@app/shared";

import type { LibraryBook } from "./library-book";

export type KnownBook = Pick<
  LibraryBook,
  "authors" | "coverMedia" | "id" | "isInReadingQueue" | "title"
>;

export function toKnownBook(book: BookView): KnownBook {
  return {
    authors: book.authors.map(({ name }) => name),
    coverMedia: book.cover ?? undefined,
    id: book.id,
    isInReadingQueue: book.isInReadingQueue,
    title: book.title,
  };
}
