import type { BookCharacterView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterBookContext, CharacterNotesBookContext } from "./character-book-context";

import {
  contextBookIdOf,
  resolveCharacterBookContext,
  resolveCharacterNotesBookContext,
  resolveCharacterRelationshipBookContext,
} from "./character-book-context";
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

describe("resolveCharacterBookContext", () => {
  it.each<{
    appearances: BookCharacterView[];
    bookId: Nullable<string>;
    expected: CharacterBookContext;
    name: string;
    withoutSelection: "global" | "onlyBook";
  }>([
    {
      appearances: [WISH, SWORD],
      bookId: "book-2",
      expected: { appearance: SWORD, kind: "book" },
      name: "an explicit linked book",
      withoutSelection: "onlyBook",
    },
    {
      appearances: [WISH, SWORD],
      bookId: "book-9",
      expected: { kind: "unavailable" },
      name: "an explicit foreign book among many",
      withoutSelection: "onlyBook",
    },
    {
      appearances: [WISH],
      bookId: "book-9",
      expected: { kind: "unavailable" },
      name: "an explicit foreign book next to the only book",
      withoutSelection: "onlyBook",
    },
    {
      appearances: [],
      bookId: "book-9",
      expected: { kind: "unavailable" },
      name: "an explicit foreign book without any books",
      withoutSelection: "onlyBook",
    },
    {
      appearances: [WISH],
      bookId: "",
      expected: { kind: "unavailable" },
      name: "an empty explicit book",
      withoutSelection: "global",
    },
    {
      appearances: [],
      bookId: null,
      expected: { kind: "unlinked" },
      name: "no selection and no books",
      withoutSelection: "onlyBook",
    },
    {
      appearances: [WISH],
      bookId: null,
      expected: { appearance: WISH, kind: "book" },
      name: "no selection and one book",
      withoutSelection: "onlyBook",
    },
    {
      appearances: [WISH, SWORD],
      bookId: null,
      expected: { kind: "global" },
      name: "no selection and many books",
      withoutSelection: "onlyBook",
    },
    {
      appearances: [],
      bookId: null,
      expected: { kind: "global" },
      name: "no selection and no books with a global default",
      withoutSelection: "global",
    },
    {
      appearances: [WISH],
      bookId: null,
      expected: { kind: "global" },
      name: "no selection and one book with a global default",
      withoutSelection: "global",
    },
  ])("resolves $name to $expected.kind", ({ appearances, bookId, expected, withoutSelection }) => {
    expect(resolveCharacterBookContext({ appearances, bookId, withoutSelection })).toEqual(
      expected,
    );
  });
});

describe("resolveCharacterNotesBookContext", () => {
  it.each<{
    appearances: BookCharacterView[];
    bookIds: string[];
    expected: CharacterNotesBookContext;
    name: string;
  }>([
    { appearances: [], bookIds: [], expected: { kind: "unlinked" }, name: "no books" },
    {
      appearances: [WISH],
      bookIds: [],
      expected: { appearance: WISH, kind: "book" },
      name: "the only book",
    },
    {
      appearances: [WISH, SWORD],
      bookIds: [],
      expected: { kind: "global" },
      name: "many books without a selection",
    },
    {
      appearances: [WISH, SWORD],
      bookIds: ["book-2", "book-2"],
      expected: { appearance: SWORD, kind: "book" },
      name: "one book named twice",
    },
    {
      appearances: [WISH],
      bookIds: ["not-a-book-id"],
      expected: { kind: "unavailable" },
      name: "a malformed book",
    },
    {
      appearances: [WISH, SWORD, BLOOD],
      bookIds: ["book-3", "book-1", "book-3"],
      expected: { appearances: [BLOOD, WISH], kind: "subset" },
      name: "a set of linked books",
    },
    {
      appearances: [WISH, SWORD],
      bookIds: ["book-1", "book-9"],
      expected: { kind: "unavailable" },
      name: "a set with a foreign book",
    },
  ])("resolves $name to $expected.kind", ({ appearances, bookIds, expected }) => {
    expect(resolveCharacterNotesBookContext({ appearances, bookIds })).toEqual(expected);
  });
});

describe("resolveCharacterRelationshipBookContext", () => {
  it.each<{
    contextBookId: Nullable<string>;
    expected: CharacterBookContext;
    filterBookId: Nullable<string>;
    name: string;
  }>([
    {
      contextBookId: null,
      expected: { kind: "global" },
      filterBookId: "book-1",
      name: "a linked filter alone",
    },
    {
      contextBookId: "book-2",
      expected: { appearance: SWORD, kind: "book" },
      filterBookId: "book-1",
      name: "a scope narrowed by another linked book",
    },
    {
      contextBookId: "book-2",
      expected: { kind: "unavailable" },
      filterBookId: "book-9",
      name: "a linked scope with a foreign filter",
    },
    {
      contextBookId: "book-9",
      expected: { kind: "unavailable" },
      filterBookId: "book-1",
      name: "a foreign scope with a linked filter",
    },
  ])("resolves $name to $expected.kind", ({ contextBookId, expected, filterBookId }) => {
    expect(
      resolveCharacterRelationshipBookContext({
        appearances: [WISH, SWORD],
        contextBookId,
        filterBookId,
      }),
    ).toEqual(expected);
  });
});

describe("contextBookIdOf", () => {
  it.each<{ context: CharacterNotesBookContext; expected: Nullable<string> }>([
    { context: { appearance: SWORD, kind: "book" }, expected: "book-2" },
    { context: { kind: "global" }, expected: null },
    { context: { kind: "unavailable" }, expected: null },
    { context: { kind: "unlinked" }, expected: null },
    { context: { appearances: [WISH, SWORD], kind: "subset" }, expected: null },
  ])("gives $expected for a $context.kind context", ({ context, expected }) => {
    expect(contextBookIdOf(context)).toBe(expected);
  });
});
