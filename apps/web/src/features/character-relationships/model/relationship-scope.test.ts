import { describe, expect, it } from "vitest";

import type { RelationshipScope } from "./relationship-scope";

import { narrowRelationshipScopeToBook } from "./relationship-scope";
import { RELATIONSHIP_FIXTURE } from "./relationships.fixtures";

const { book: BOOK, geralt: GERALT, secondBook: SECOND_BOOK } = RELATIONSHIP_FIXTURE;

const SERIES_ID = "5a5a5a5a-0000-4000-8000-000000000003";

const SCOPES = {
  book: { bookId: BOOK.id, kind: "book" },
  character: { characterId: GERALT.id, contextBookId: null, kind: "character" },
  series: { contextBookId: BOOK.id, kind: "series", seriesId: SERIES_ID },
} as const satisfies Record<string, RelationshipScope>;

describe("narrowRelationshipScopeToBook", () => {
  it("keeps the scope as it is without a book", () => {
    const narrowed = narrowRelationshipScopeToBook({ bookId: null, scope: SCOPES.character });

    expect(narrowed).toEqual({ characterId: GERALT.id, contextBookId: null, kind: "character" });
  });

  it("keeps a book scope on its own book", () => {
    const narrowed = narrowRelationshipScopeToBook({ bookId: SECOND_BOOK.id, scope: SCOPES.book });

    expect(narrowed).toEqual({ bookId: BOOK.id, kind: "book" });
  });

  it("narrows a character scope to the book", () => {
    const narrowed = narrowRelationshipScopeToBook({
      bookId: SECOND_BOOK.id,
      scope: SCOPES.character,
    });

    expect(narrowed).toEqual({
      characterId: GERALT.id,
      contextBookId: SECOND_BOOK.id,
      kind: "character",
    });
  });

  it("narrows a series scope to the book in place of its context book", () => {
    const narrowed = narrowRelationshipScopeToBook({
      bookId: SECOND_BOOK.id,
      scope: SCOPES.series,
    });

    expect(narrowed).toEqual({
      contextBookId: SECOND_BOOK.id,
      kind: "series",
      seriesId: SERIES_ID,
    });
  });
});
