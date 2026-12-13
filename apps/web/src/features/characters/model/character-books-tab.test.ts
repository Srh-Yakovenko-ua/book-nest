import type { BookCharacterView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterBooksFilters } from "./character-books-tab";

import {
  CHARACTER_BOOKS_LIST,
  countCharacterBooksByImpression,
  filterCharacterBooks,
  hasCharacterBooksCriteria,
  hasVisibleImpression,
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
const STORMS = appearanceIn("book-4", "Сезон гроз", {
  hiddenFields: ["portrait"],
  personalImpression: "Старий знайомий",
});

const SAGA = {
  baptism: appearanceIn("3c8e5a4b-6d7f-4a9b-8c1d-2e3f4a5b6c7d", "Хрещення вогнем", {
    personalImpression: "Дорослішає",
  }),
  contempt: appearanceIn("1a6c3e2f-4b5d-4e7f-8a9b-0c1d2e3f4a5b", "Час презирства", {
    personalImpression: "Ламає героя",
  }),
  harvest: appearanceIn("4d9f6b5c-7e8a-4b0c-9d2e-3f4a5b6c7d8e", "Час жнив"),
  wrath: appearanceIn("2b7d4f3a-5c6e-4f8a-9b0c-1d2e3f4a5b6c", "Час гніву", {
    hiddenFields: ["personalImpression"],
    personalImpression: "Прихований",
  }),
};

function bookIdsOf(appearances: readonly BookCharacterView[]): string[] {
  return appearances.map((appearance) => appearance.bookId);
}

describe("filterCharacterBooks", () => {
  it.each<{ expected: string[]; filters: CharacterBooksFilters }>([
    { expected: ["book-1", "book-2", "book-3"], filters: { impressions: "all", query: "" } },
    { expected: ["book-2"], filters: { impressions: "all", query: "меч" } },
    { expected: ["book-3"], filters: { impressions: "all", query: "  КРОВ " } },
    { expected: ["book-1"], filters: { impressions: "with", query: "" } },
    { expected: [], filters: { impressions: "with", query: "меч" } },
    { expected: ["book-2", "book-3"], filters: { impressions: "without", query: "" } },
    { expected: ["book-2"], filters: { impressions: "without", query: "меч" } },
  ])("keeps $expected for $filters", ({ expected, filters }) => {
    expect(
      filterCharacterBooks({ appearances: [WISH, SWORD, BLOOD], filters }).map(
        (appearance) => appearance.bookId,
      ),
    ).toEqual(expected);
  });

  it.each<{ expected: BookCharacterView[]; filters: CharacterBooksFilters }>([
    { expected: [SAGA.contempt], filters: { impressions: "with", query: " час " } },
    { expected: [SAGA.wrath, SAGA.harvest], filters: { impressions: "without", query: "ЧАС" } },
    {
      expected: [SAGA.contempt, SAGA.wrath, SAGA.harvest],
      filters: { impressions: "all", query: "Час" },
    },
  ])(
    "keeps only the books that match both the search and the $filters.impressions filter",
    ({ expected, filters }) => {
      const appearances = [SAGA.contempt, SAGA.wrath, SAGA.baptism, SAGA.harvest];

      expect(bookIdsOf(filterCharacterBooks({ appearances, filters }))).toEqual(
        bookIdsOf(expected),
      );
    },
  );

  it("keeps the books in the order they came in", () => {
    const appearances = [SAGA.harvest, SAGA.contempt, SAGA.wrath];

    expect(
      bookIdsOf(
        filterCharacterBooks({ appearances, filters: { impressions: "all", query: "час" } }),
      ),
    ).toEqual([
      "4d9f6b5c-7e8a-4b0c-9d2e-3f4a5b6c7d8e",
      "1a6c3e2f-4b5d-4e7f-8a9b-0c1d2e3f4a5b",
      "2b7d4f3a-5c6e-4f8a-9b0c-1d2e3f4a5b6c",
    ]);
  });
});

describe("hasVisibleImpression", () => {
  it.each([
    { appearance: WISH, expected: true, name: "a written impression" },
    { appearance: SWORD, expected: false, name: "an impression hidden by a spoiler" },
    { appearance: BLOOD, expected: false, name: "a whitespace-only impression" },
    { appearance: SAGA.harvest, expected: false, name: "no impression" },
    { appearance: STORMS, expected: true, name: "an impression next to a hidden portrait" },
  ])("treats $name as visible: $expected", ({ appearance, expected }) => {
    expect(hasVisibleImpression(appearance)).toBe(expected);
  });
});

describe("countCharacterBooksByImpression", () => {
  it("counts a hidden, blank or missing impression under the books without one", () => {
    expect(countCharacterBooksByImpression([WISH, SWORD, BLOOD, SAGA.harvest, STORMS])).toEqual({
      all: 5,
      with: 2,
      without: 3,
    });
  });

  it("counts nothing for a character without books", () => {
    expect(countCharacterBooksByImpression([])).toEqual({ all: 0, with: 0, without: 0 });
  });
});

describe("hasCharacterBooksCriteria", () => {
  it.each<{ expected: boolean; filters: CharacterBooksFilters; name: string }>([
    { expected: false, filters: CHARACTER_BOOKS_LIST.noFilters, name: "no filters" },
    { expected: false, filters: { impressions: "all", query: "   " }, name: "a blank search" },
    { expected: true, filters: { impressions: "all", query: "меч" }, name: "a search" },
    { expected: true, filters: { impressions: "with", query: "" }, name: "books with impressions" },
    {
      expected: true,
      filters: { impressions: "without", query: "" },
      name: "books without impressions",
    },
  ])("reports $expected for $name", ({ expected, filters }) => {
    expect(hasCharacterBooksCriteria(filters)).toBe(expected);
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
    { count: 7, expected: false },
    { count: 14, expected: false },
    { count: 15, expected: true },
    { count: 16, expected: true },
  ])("shows the search for $count books: $expected", ({ count, expected }) => {
    const appearances = Array.from({ length: count }, (_, index) =>
      appearanceIn(`book-${index}`, `Книга ${index}`),
    );

    expect(showsCharacterBooksSearch(appearances)).toBe(expected);
  });
});
