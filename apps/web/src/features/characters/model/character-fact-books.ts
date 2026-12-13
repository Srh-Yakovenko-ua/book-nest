import type { BookCharacterView, Nullable } from "@app/shared";

import type { CharacterBookContext } from "./character-book-context";

export type CharacterFactBook = {
  id: string;
  title: string;
};

export type CharacterFactBookChoice =
  { book: CharacterFactBook; kind: "fixed" } | { books: CharacterFactBook[]; kind: "pick" };

export type CharacterFactBooks = {
  books: CharacterFactBook[];
  filter: Nullable<CharacterFactBook>;
};

export function characterFactBooksOf({
  appearances,
  context,
}: {
  appearances: readonly BookCharacterView[];
  context: CharacterBookContext;
}): CharacterFactBooks {
  return {
    books: appearances.map(factBookOf),
    filter: context.kind === "book" ? factBookOf(context.appearance) : null,
  };
}

export function factBookChoiceOf({
  books,
  filter,
}: CharacterFactBooks): Nullable<CharacterFactBookChoice> {
  if (filter !== null) return { book: filter, kind: "fixed" };
  return books.length === 0 ? null : { books, kind: "pick" };
}

function factBookOf({ book }: BookCharacterView): CharacterFactBook {
  return { id: book.id, title: book.title };
}
