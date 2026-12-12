import type { BookCharacterView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterBooksFilters } from "./character-books-tab";

import {
  filterCharacterBooks,
  resolveCharacterBooksTabView,
  showsCharacterBooksSearch,
} from "./character-books-tab";
import { makeBookCharacterView, makeCharacterAppearanceBook } from "./characters.fixtures";

function appearanceIn(
  bookId: string,
  title: string,
  overrides: Partial<BookCharacterView> = {},
): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id: bookId, title }),
    bookId,
    id: `appearance-${bookId}`,
    ...overrides,
  });
}

const WISH = appearanceIn("book-1", "Останнє бажання", { personalImpression: "Сильний" });
const SWORD = appearanceIn("book-2", "Меч призначення", {
  hiddenFields: ["personalImpression"],
  personalImpression: "Прихований",
});
const BLOOD = appearanceIn("book-3", "Кров ельфів", { personalImpression: "   " });

describe("filterCharacterBooks", () => {
  it.each<{ expected: string[]; filters: CharacterBooksFilters }>([
    { expected: ["book-1", "book-2", "book-3"], filters: { query: "", withImpressions: false } },
    { expected: ["book-2"], filters: { query: "меч", withImpressions: false } },
    { expected: ["book-3"], filters: { query: "  КРОВ ", withImpressions: false } },
    { expected: ["book-1"], filters: { query: "", withImpressions: true } },
    { expected: [], filters: { query: "меч", withImpressions: true } },
  ])("keeps $expected for $filters", ({ expected, filters }) => {
    expect(
      filterCharacterBooks({ appearances: [WISH, SWORD, BLOOD], filters }).map(
        (appearance) => appearance.bookId,
      ),
    ).toEqual(expected);
  });
});

describe("resolveCharacterBooksTabView", () => {
  it.each<{
    appearances: BookCharacterView[];
    expected: ReturnType<typeof resolveCharacterBooksTabView>;
    name: string;
    selectedBookId: Nullable<string>;
  }>([
    { appearances: [], expected: { kind: "empty" }, name: "no books", selectedBookId: null },
    {
      appearances: [],
      expected: { kind: "empty" },
      name: "no books with a selected book",
      selectedBookId: "book-1",
    },
    {
      appearances: [WISH],
      expected: { appearance: WISH, canReturn: false, kind: "detail" },
      name: "one book",
      selectedBookId: null,
    },
    {
      appearances: [WISH],
      expected: { appearance: WISH, canReturn: false, kind: "detail" },
      name: "one book that is selected",
      selectedBookId: "book-1",
    },
    {
      appearances: [WISH],
      expected: { canReturn: true, kind: "missing" },
      name: "one book and a foreign selection",
      selectedBookId: "book-9",
    },
    {
      appearances: [WISH, SWORD],
      expected: { kind: "list" },
      name: "many books",
      selectedBookId: null,
    },
    {
      appearances: [WISH, SWORD],
      expected: { appearance: SWORD, canReturn: true, kind: "detail" },
      name: "many books with one selected",
      selectedBookId: "book-2",
    },
    {
      appearances: [WISH, SWORD],
      expected: { canReturn: true, kind: "missing" },
      name: "many books and a foreign selection",
      selectedBookId: "book-9",
    },
  ])("resolves $name", ({ appearances, expected, selectedBookId }) => {
    expect(resolveCharacterBooksTabView({ appearances, selectedBookId })).toEqual(expected);
  });
});

describe("showsCharacterBooksSearch", () => {
  it.each([
    { count: 5, expected: false },
    { count: 6, expected: true },
    { count: 7, expected: true },
  ])("shows the search for $count books: $expected", ({ count, expected }) => {
    const appearances = Array.from({ length: count }, (_, index) =>
      appearanceIn(`book-${index}`, `Книга ${index}`),
    );

    expect(showsCharacterBooksSearch(appearances)).toBe(expected);
  });
});
