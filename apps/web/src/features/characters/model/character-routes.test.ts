import { describe, expect, it } from "vitest";

import {
  getBookCharactersPath,
  getCharacterDetailsPath,
  getCharacterEditPath,
} from "./character-routes";

describe("getCharacterDetailsPath", () => {
  it.each<{ args: Parameters<typeof getCharacterDetailsPath>[0]; expected: string; name: string }>([
    { args: { characterId: "char-1" }, expected: "/characters/char-1", name: "no tab" },
    {
      args: { characterId: "char-1", tab: "overview" },
      expected: "/characters/char-1",
      name: "the default overview tab",
    },
    {
      args: { characterId: "char-1", tab: "books" },
      expected: "/characters/char-1?tab=books",
      name: "the books tab without a book",
    },
    {
      args: { bookId: "book-1", characterId: "char-1", tab: "books" },
      expected: "/characters/char-1?tab=books&bookId=book-1",
      name: "the books tab with a book",
    },
    {
      args: { characterId: "char-1", tab: "facts" },
      expected: "/characters/char-1?tab=facts",
      name: "the facts tab without a book filter",
    },
    {
      args: { characterId: "char-1", factBookId: "book-1", tab: "facts" },
      expected: "/characters/char-1?tab=facts&factBookId=book-1",
      name: "the facts tab with a book filter",
    },
    {
      args: { characterId: "char-1", tab: "relationships" },
      expected: "/characters/char-1?tab=relationships",
      name: "the relationships tab without a context",
    },
    {
      args: { characterId: "char-1", relContext: "book-1", tab: "relationships" },
      expected: "/characters/char-1?tab=relationships&relContext=book-1",
      name: "the relationships tab with a book context",
    },
    {
      args: { characterId: "char-1", tab: "notes" },
      expected: "/characters/char-1?tab=notes",
      name: "the notes tab without a book",
    },
    {
      args: { characterId: "char-1", noteBook: "book-1", tab: "notes" },
      expected: "/characters/char-1?tab=notes&noteBook=book-1",
      name: "the notes tab with a book",
    },
  ])("builds the canonical path for $name", ({ args, expected }) => {
    expect(getCharacterDetailsPath(args)).toBe(expected);
  });

  it("never writes the legacy view param", () => {
    expect(
      getCharacterDetailsPath({ bookId: "book-1", characterId: "char-1", tab: "books" }),
    ).not.toContain("view=");
  });
});

describe("getCharacterEditPath", () => {
  it.each([
    { args: { characterId: "char-1" }, expected: "/characters/char-1/edit" },
    {
      args: { bookId: "book-1", characterId: "char-1" },
      expected: "/characters/char-1/edit?bookId=book-1",
    },
  ])("builds $expected", ({ args, expected }) => {
    expect(getCharacterEditPath(args)).toBe(expected);
  });
});

describe("getBookCharactersPath", () => {
  it("opens the characters tab of the book", () => {
    expect(getBookCharactersPath("book-1")).toBe("/books/book-1?tab=characters");
  });
});
