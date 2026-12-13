import type { CharacterBookExploreSummaryView } from "@app/shared";

import { describe, expect, it } from "vitest";

import { exploreSummaryOfBook } from "./character-explore-summary";

function bookSummary(bookId: string): CharacterBookExploreSummaryView {
  return {
    bookId,
    factsCount: 2,
    graph: { canExploreFamilyTree: false, canExplorePerson: true },
    notesCount: 1,
    relationships: {
      categoryCounts: {
        all: 1,
        byCategory: {
          conflict: 0,
          custom: 0,
          family: 1,
          hierarchy: 0,
          mentorship: 0,
          romantic: 0,
          social: 0,
          supernatural: 0,
        },
      },
      relatedCharacterCount: 1,
      relationshipCount: 1,
    },
  };
}

describe("exploreSummaryOfBook", () => {
  const summary = { books: [bookSummary("book-1"), bookSummary("book-2")], characterId: "char-1" };

  it("finds the summary of the asked book", () => {
    expect(exploreSummaryOfBook({ bookId: "book-2", summary })).toEqual(bookSummary("book-2"));
  });

  it("answers null for a book the character does not appear in", () => {
    expect(exploreSummaryOfBook({ bookId: "book-3", summary })).toBeNull();
  });
});
