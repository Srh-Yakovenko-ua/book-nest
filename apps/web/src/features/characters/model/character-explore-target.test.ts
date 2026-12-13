import type { CharacterBookExploreSummaryView } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterExploreAction, CharacterExploreTarget } from "./character-explore-target";
import type { CharacterRailScope } from "./character-rail-scope";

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
const BLOOD = makeBookCharacterView({
  book: makeCharacterAppearanceBook({ id: "book-3", title: "Кров ельфів" }),
  bookId: "book-3",
  id: "book-char-3",
});
const APPEARANCES = [WISH, SWORD, BLOOD];
const GLOBAL: CharacterRailScope = { kind: "global" };

function bookWith(
  bookId: string,
  graph: Partial<CharacterBookExploreSummaryView["graph"]>,
): CharacterBookExploreSummaryView {
  return {
    bookId,
    factsCount: 0,
    graph: { canExploreFamilyTree: false, canExplorePerson: false, ...graph },
    notesCount: 0,
    relationships: {
      categoryCounts: {
        all: 0,
        byCategory: {
          conflict: 0,
          custom: 0,
          family: 0,
          hierarchy: 0,
          mentorship: 0,
          romantic: 0,
          social: 0,
          supernatural: 0,
        },
      },
      relatedCharacterCount: 0,
      relationshipCount: 0,
    },
  };
}

describe("resolveCharacterExploreTarget", () => {
  it.each<{
    action: CharacterExploreAction;
    books: CharacterBookExploreSummaryView[];
    expected: CharacterExploreTarget;
    name: string;
    scope: CharacterRailScope;
  }>([
    {
      action: "person",
      books: [bookWith("book-1", {}), bookWith("book-2", { canExploreFamilyTree: true })],
      expected: { kind: "hidden" },
      name: "no suitable book",
      scope: GLOBAL,
    },
    {
      action: "person",
      books: [bookWith("book-1", {}), bookWith("book-2", { canExplorePerson: true })],
      expected: { bookId: "book-2", kind: "direct" },
      name: "the only suitable book",
      scope: GLOBAL,
    },
    {
      action: "tree",
      books: [
        bookWith("book-1", { canExploreFamilyTree: true }),
        bookWith("book-2", { canExplorePerson: true }),
        bookWith("book-3", { canExploreFamilyTree: true }),
      ],
      expected: { appearances: [WISH, BLOOD], kind: "choose" },
      name: "only the books that suit the action",
      scope: GLOBAL,
    },
    {
      action: "person",
      books: [
        bookWith("book-1", { canExplorePerson: true }),
        bookWith("book-9", { canExplorePerson: true }),
      ],
      expected: { bookId: "book-1", kind: "direct" },
      name: "past a summary book the character no longer appears in",
      scope: GLOBAL,
    },
    {
      action: "tree",
      books: [
        bookWith("book-1", { canExploreFamilyTree: true }),
        bookWith("book-2", { canExploreFamilyTree: true }),
      ],
      expected: { bookId: "book-2", kind: "direct" },
      name: "the scope book among several suitable ones",
      scope: { appearance: SWORD, kind: "book" },
    },
    {
      action: "tree",
      books: [
        bookWith("book-1", { canExploreFamilyTree: true }),
        bookWith("book-2", { canExplorePerson: true }),
      ],
      expected: { kind: "hidden" },
      name: "nothing instead of another book when the scope book does not suit",
      scope: { appearance: SWORD, kind: "book" },
    },
  ])("resolves $name", ({ action, books, expected, scope }) => {
    expect(
      resolveCharacterExploreTarget({ action, appearances: APPEARANCES, books, scope }),
    ).toEqual(expected);
  });
});
