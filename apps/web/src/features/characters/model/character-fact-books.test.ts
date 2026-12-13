import type { BookCharacterView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterBookContext } from "./character-book-context";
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
    context: CharacterBookContext;
    expected: CharacterFactBooks;
    name: string;
  }>([
    {
      appearances: [],
      choice: null,
      context: { kind: "unlinked" },
      expected: { books: [], filter: null },
      name: "no books",
    },
    {
      appearances: [WISH],
      choice: { book: WISH_BOOK, kind: "fixed" },
      context: { appearance: WISH, kind: "book" },
      expected: { books: [WISH_BOOK], filter: WISH_BOOK },
      name: "the only book",
    },
    {
      appearances: [WISH, SWORD],
      choice: { books: [WISH_BOOK, SWORD_BOOK], kind: "pick" },
      context: { kind: "global" },
      expected: { books: [WISH_BOOK, SWORD_BOOK], filter: null },
      name: "all books",
    },
    {
      appearances: [WISH, SWORD],
      choice: { book: SWORD_BOOK, kind: "fixed" },
      context: { appearance: SWORD, kind: "book" },
      expected: { books: [WISH_BOOK, SWORD_BOOK], filter: SWORD_BOOK },
      name: "one of many books",
    },
  ])("offers $name", ({ appearances, choice, context, expected }) => {
    const factBooks = characterFactBooksOf({ appearances, context });

    expect(factBooks).toEqual(expected);
    expect(factBookChoiceOf(factBooks)).toEqual(choice);
  });
});
