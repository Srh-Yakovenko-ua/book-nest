import { describe, expect, it } from "vitest";

import type { CharacterNotesBookContext } from "./character-book-context";
import type { CharacterBooksTabView } from "./character-books-tab";
import type { CharacterRailScopeResolution } from "./character-rail-scope";
import type { CharacterScopedTab } from "./character-routes";

import { resolveCharacterRailScope } from "./character-rail-scope";
import { CHARACTER_SCOPED_TABS } from "./character-routes";
import { makeBookCharacterView, makeCharacterAppearanceBook } from "./characters.fixtures";

const WISH = makeBookCharacterView({
  book: makeCharacterAppearanceBook({ id: "book-1", title: "Останнє бажання" }),
  bookId: "book-1",
});
const SWORD = makeBookCharacterView({
  book: makeCharacterAppearanceBook({ id: "book-2", title: "Меч призначення" }),
  bookId: "book-2",
  id: "book-char-2",
});
const BOOKS_LIST: CharacterBooksTabView = { kind: "list" };
const OPENED_WISH: CharacterBooksTabView = { appearance: WISH, canReturn: true, kind: "detail" };
const UNAVAILABLE: Record<CharacterScopedTab, CharacterNotesBookContext> = {
  facts: { kind: "unavailable" },
  notes: { kind: "unavailable" },
  relationships: { kind: "unavailable" },
};

describe("resolveCharacterRailScope", () => {
  it.each<{
    booksView: CharacterBooksTabView;
    expected: CharacterRailScopeResolution;
    name: string;
  }>([
    {
      booksView: OPENED_WISH,
      expected: { appearance: WISH, kind: "book" },
      name: "the opened book",
    },
    {
      booksView: { appearance: WISH, canReturn: false, kind: "detail" },
      expected: { appearance: WISH, kind: "book" },
      name: "the only book without a list",
    },
    { booksView: BOOKS_LIST, expected: { kind: "global" }, name: "global for the list" },
    {
      booksView: { kind: "empty" },
      expected: { kind: "global" },
      name: "global for a character without books",
    },
    {
      booksView: { canReturn: true, kind: "missing" },
      expected: { kind: "unavailable" },
      name: "unavailable for a book outside the appearances",
    },
  ])("takes $name on the books tab", ({ booksView, expected }) => {
    expect(resolveCharacterRailScope({ booksView, contexts: UNAVAILABLE, tab: "books" })).toEqual(
      expected,
    );
  });

  it.each<{
    context: CharacterNotesBookContext;
    expected: CharacterRailScopeResolution;
  }>([
    {
      context: { appearance: SWORD, kind: "book" },
      expected: { appearance: SWORD, kind: "book" },
    },
    { context: { kind: "global" }, expected: { kind: "global" } },
    { context: { appearances: [WISH, SWORD], kind: "subset" }, expected: { kind: "global" } },
    { context: { kind: "unavailable" }, expected: { kind: "unavailable" } },
    { context: { kind: "unlinked" }, expected: { kind: "global" } },
  ])("follows a $context.kind context of the content tabs", ({ context, expected }) => {
    const scopes = CHARACTER_SCOPED_TABS.map((tab) =>
      resolveCharacterRailScope({
        booksView: OPENED_WISH,
        contexts: { ...UNAVAILABLE, [tab]: context },
        tab,
      }),
    );

    expect(scopes).toEqual([expected, expected, expected]);
  });

  it("stays global on the overview", () => {
    expect(
      resolveCharacterRailScope({
        booksView: OPENED_WISH,
        contexts: UNAVAILABLE,
        tab: "overview",
      }),
    ).toEqual({ kind: "global" });
  });
});
