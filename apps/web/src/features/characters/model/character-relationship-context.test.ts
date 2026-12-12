import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CharacterRelationshipContext } from "./character-relationship-context";

import {
  relationshipContextBookIdOf,
  resolveCharacterRelationshipContext,
} from "./character-relationship-context";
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

describe("resolveCharacterRelationshipContext", () => {
  it.each<{
    expected: CharacterRelationshipContext;
    expectedBookId: Nullable<string>;
    relContext: Nullable<string>;
  }>([
    { expected: { kind: "global" }, expectedBookId: null, relContext: null },
    {
      expected: { appearance: SWORD, kind: "book" },
      expectedBookId: "book-2",
      relContext: "book-2",
    },
    {
      expected: { appearance: WISH, kind: "book" },
      expectedBookId: "book-1",
      relContext: "book-1",
    },
    { expected: { kind: "unknown" }, expectedBookId: null, relContext: "book-9" },
  ])(
    "resolves relContext $relContext to $expected.kind",
    ({ expected, expectedBookId, relContext }) => {
      const context = resolveCharacterRelationshipContext({
        appearances: [WISH, SWORD],
        relContext,
      });

      expect(context).toEqual(expected);
      expect(relationshipContextBookIdOf(context)).toBe(expectedBookId);
    },
  );

  it("treats a book context as unknown when the character has no books", () => {
    expect(resolveCharacterRelationshipContext({ appearances: [], relContext: "book-1" })).toEqual({
      kind: "unknown",
    });
  });
});
