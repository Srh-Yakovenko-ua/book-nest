import type { BookCharacterView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterFactBookChoice, CharacterFactBooks } from "./character-fact-books";

import { characterFactBooksOf, factBookChoiceOf } from "./character-fact-books";
import { makeBookCharacterView, makeCharacterAppearanceBook } from "./characters.fixtures";

const WISH_BOOK = { id: "book-1", title: "Останнє бажання" };
const SWORD_BOOK = { id: "book-2", title: "Меч призначення" };

const WISH = makeBookCharacterView({
  book: makeCharacterAppearanceBook(WISH_BOOK),
  bookId: WISH_BOOK.id,
});
const SWORD = makeBookCharacterView({
  book: makeCharacterAppearanceBook(SWORD_BOOK),
  bookId: SWORD_BOOK.id,
  id: "book-char-2",
});

describe("characterFactBooksOf and factBookChoiceOf", () => {
  it.each<{
    appearances: BookCharacterView[];
    choice: Nullable<CharacterFactBookChoice>;
    expected: CharacterFactBooks;
    factBookId: Nullable<string>;
    name: string;
  }>([
    {
      appearances: [],
      choice: null,
      expected: { books: [], filter: null, scoped: null },
      factBookId: null,
      name: "no books",
    },
    {
      appearances: [WISH],
      choice: { book: WISH_BOOK, kind: "fixed" },
      expected: { books: [WISH_BOOK], filter: null, scoped: WISH_BOOK },
      factBookId: null,
      name: "one book",
    },
    {
      appearances: [WISH],
      choice: { book: WISH_BOOK, kind: "fixed" },
      expected: { books: [WISH_BOOK], filter: null, scoped: WISH_BOOK },
      factBookId: "book-9",
      name: "one book and a foreign filter",
    },
    {
      appearances: [WISH, SWORD],
      choice: { books: [WISH_BOOK, SWORD_BOOK], kind: "pick" },
      expected: { books: [WISH_BOOK, SWORD_BOOK], filter: null, scoped: null },
      factBookId: null,
      name: "many books without a filter",
    },
    {
      appearances: [WISH, SWORD],
      choice: { book: SWORD_BOOK, kind: "fixed" },
      expected: { books: [WISH_BOOK, SWORD_BOOK], filter: SWORD_BOOK, scoped: SWORD_BOOK },
      factBookId: "book-2",
      name: "many books filtered to one",
    },
    {
      appearances: [WISH, SWORD],
      choice: { books: [WISH_BOOK, SWORD_BOOK], kind: "pick" },
      expected: { books: [WISH_BOOK, SWORD_BOOK], filter: null, scoped: null },
      factBookId: "book-9",
      name: "many books and a foreign filter",
    },
  ])("resolves $name", ({ appearances, choice, expected, factBookId }) => {
    const factBooks = characterFactBooksOf({ appearances, factBookId });

    expect(factBooks).toEqual(expected);
    expect(factBookChoiceOf(factBooks)).toEqual(choice);
  });
});
