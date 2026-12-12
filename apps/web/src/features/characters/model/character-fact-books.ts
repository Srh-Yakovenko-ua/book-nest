import type { BookCharacterView, Nullable } from "@app/shared";

export type CharacterFactBook = {
  id: string;
  title: string;
};

export type CharacterFactBookChoice =
  { book: CharacterFactBook; kind: "fixed" } | { books: CharacterFactBook[]; kind: "pick" };

export type CharacterFactBooks = {
  books: CharacterFactBook[];
  filter: Nullable<CharacterFactBook>;
  scoped: Nullable<CharacterFactBook>;
};

export function characterFactBooksOf({
  appearances,
  factBookId,
}: {
  appearances: readonly BookCharacterView[];
  factBookId: Nullable<string>;
}): CharacterFactBooks {
  const books = appearances.map(({ book }) => ({ id: book.id, title: book.title }));
  const [onlyBook, ...otherBooks] = books;
  if (onlyBook === undefined) return { books, filter: null, scoped: null };
  if (otherBooks.length === 0) return { books, filter: null, scoped: onlyBook };

  const filter = books.find((book) => book.id === factBookId) ?? null;
  return { books, filter, scoped: filter };
}

export function factBookChoiceOf({
  books,
  scoped,
}: Pick<CharacterFactBooks, "books" | "scoped">): Nullable<CharacterFactBookChoice> {
  if (scoped !== null) return { book: scoped, kind: "fixed" };
  return books.length === 0 ? null : { books, kind: "pick" };
}
