import type { BookCharacterView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterExploreTarget } from "./character-explore-target";

import { resolveCharacterExploreTarget } from "./character-explore-target";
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

describe("resolveCharacterExploreTarget", () => {
  it.each<{
    appearances: BookCharacterView[];
    expected: CharacterExploreTarget;
    name: string;
    selectedBookId: Nullable<string>;
  }>([
    { appearances: [], expected: { kind: "unlinked" }, name: "no books", selectedBookId: null },
    {
      appearances: [],
      expected: { kind: "unlinked" },
      name: "no books and a stale selection",
      selectedBookId: "book-1",
    },
    {
      appearances: [WISH],
      expected: { bookId: "book-1", kind: "direct" },
      name: "one book",
      selectedBookId: null,
    },
    {
      appearances: [WISH],
      expected: { bookId: "book-1", kind: "direct" },
      name: "one book and a foreign selection",
      selectedBookId: "book-9",
    },
    {
      appearances: [WISH, SWORD],
      expected: { appearances: [WISH, SWORD], kind: "choose" },
      name: "many books",
      selectedBookId: null,
    },
    {
      appearances: [WISH, SWORD],
      expected: { bookId: "book-2", kind: "direct" },
      name: "many books with an explicit book",
      selectedBookId: "book-2",
    },
    {
      appearances: [WISH, SWORD],
      expected: { appearances: [WISH, SWORD], kind: "choose" },
      name: "many books and a foreign selection",
      selectedBookId: "book-9",
    },
  ])("resolves $name", ({ appearances, expected, selectedBookId }) => {
    expect(resolveCharacterExploreTarget({ appearances, selectedBookId })).toEqual(expected);
  });
});
