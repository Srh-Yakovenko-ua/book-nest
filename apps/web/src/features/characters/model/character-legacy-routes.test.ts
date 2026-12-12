import { describe, expect, it } from "vitest";

import {
  mapLegacyCharacterDetailsHref,
  mapLegacyCharacterEditHref,
} from "./character-legacy-routes";

describe("mapLegacyCharacterDetailsHref", () => {
  it.each([
    { expected: null, name: "a bare hub URL", search: "" },
    { expected: null, name: "a canonical facts URL", search: "tab=facts&factBookId=book-1" },
    { expected: null, name: "a canonical notes URL", search: "tab=notes&noteBook=book-1" },
    {
      expected: null,
      name: "a canonical relationships URL",
      search: "tab=relationships&relContext=book-1",
    },
    { expected: null, name: "the books tab with a book", search: "tab=books&bookId=book-1" },
    { expected: "/characters/char-1", name: "a lone global view", search: "view=global" },
    {
      expected: "/characters/char-1?tab=facts&q=silver",
      name: "a global view on the facts tab",
      search: "view=global&tab=facts&q=silver",
    },
    {
      expected: "/characters/char-1?tab=books&bookId=book-1",
      name: "a view on the books tab with a book",
      search: "view=global&tab=books&bookId=book-1",
    },
    {
      expected: "/characters/char-1?bookId=book-1&tab=books",
      name: "a book without a tab",
      search: "bookId=book-1",
    },
    {
      expected: "/characters/char-1?bookId=book-1&tab=books",
      name: "a book with a view and no tab",
      search: "view=global&bookId=book-1",
    },
    {
      expected: "/characters/char-1?bookId=book-1&tab=books",
      name: "a book on the overview tab",
      search: "bookId=book-1&tab=overview",
    },
    {
      expected: "/characters/char-1?bookId=book-1&tab=books",
      name: "a book on an unknown tab",
      search: "bookId=book-1&tab=timeline",
    },
    {
      expected: "/characters/char-1?tab=facts&q=silver&factBookId=book-1",
      name: "a book on the facts tab",
      search: "bookId=book-1&tab=facts&q=silver",
    },
    {
      expected:
        "/characters/char-1?tab=relationships&relQ=brother&relSort=newest&relContext=book-1",
      name: "a book on the relationships tab",
      search: "bookId=book-1&tab=relationships&relQ=brother&relSort=newest",
    },
    {
      expected: "/characters/char-1?tab=notes&noteBook=book-1&noteSort=page",
      name: "a book on the notes tab",
      search: "bookId=book-1&tab=notes",
    },
    {
      expected: "/characters/char-1?tab=notes&noteBook=book-1&noteSort=page",
      name: "a book on the notes tab with a stale note book",
      search: "bookId=book-1&tab=notes&noteBook=book-2",
    },
    {
      expected: "/characters/char-1?tab=notes&noteSort=newest&noteQ=ring&noteBook=book-1",
      name: "a book on the notes tab with an explicit sort",
      search: "view=global&bookId=book-1&tab=notes&noteSort=newest&noteQ=ring",
    },
  ])("maps $name", ({ expected, search }) => {
    expect(
      mapLegacyCharacterDetailsHref({
        characterId: "char-1",
        search: new URLSearchParams(search),
      }),
    ).toBe(expected);
  });
});

describe("mapLegacyCharacterEditHref", () => {
  it.each([
    { expected: null, search: "" },
    { expected: null, search: "bookId=book-1" },
    { expected: "/characters/char-1/edit", search: "view=global" },
    { expected: "/characters/char-1/edit?bookId=book-1", search: "view=global&bookId=book-1" },
  ])("maps the edit search '$search'", ({ expected, search }) => {
    expect(
      mapLegacyCharacterEditHref({ characterId: "char-1", search: new URLSearchParams(search) }),
    ).toBe(expected);
  });
});
