import { describe, expect, it } from "vitest";

import type { ImpactRelationshipSource } from "./character-impact.js";
import type { RelationshipBookStateSource } from "./character-relationship.mapper.js";
import type {
  ReaderBook,
  ReaderBookPosition,
  RelationshipReaderContext,
} from "./relationship-reader-projection.js";

import {
  countReaderSafeRelationships,
  deletionRemovalScope,
  stateBookIdsOf,
  unlinkRemovalScope,
} from "./character-impact.js";

const BOOK_IDS = {
  first: "11111111-1111-4111-8111-111111111111",
  second: "22222222-2222-4222-8222-222222222222",
  unread: "33333333-3333-4333-8333-333333333333",
} as const;

const STAMP = new Date("2026-03-01T10:00:00.000Z");

function bookState(
  id: string,
  overrides: Partial<RelationshipBookStateSource> = {},
): RelationshipBookStateSource {
  return {
    bookId: BOOK_IDS.first,
    createdAt: STAMP,
    description: null,
    endedAudioSeconds: null,
    endedChapter: null,
    endedPage: null,
    hideRelationshipAsSpoiler: false,
    id,
    introducedAudioSeconds: null,
    introducedChapter: null,
    introducedPage: null,
    isDescriptionSpoiler: false,
    isTypeSpoiler: false,
    relationshipId: "relationship",
    status: "active",
    updatedAt: STAMP,
    ...overrides,
  };
}

function directContext(bookId: string, books: ReaderBook[]): RelationshipReaderContext {
  return {
    books: new Map(books.map((book) => [book.id, book])),
    scope: { bookId, kind: "direct" },
  };
}

function globalContext(books: ReaderBook[]): RelationshipReaderContext {
  return {
    books: new Map(books.map((book) => [book.id, book])),
    scope: { kind: "global" },
  };
}

function readerBook(id: string, position: ReaderBookPosition = { kind: "finished" }): ReaderBook {
  return { id, partNumber: null, position, seriesId: null, title: `Book ${id}` };
}

function relationship(bookStates: RelationshipBookStateSource[]): ImpactRelationshipSource {
  return { bookStates, createdAt: STAMP, updatedAt: STAMP };
}

describe("countReaderSafeRelationships", () => {
  it("counts every visible state across books in the global context", () => {
    const result = countReaderSafeRelationships({
      context: globalContext([readerBook(BOOK_IDS.first), readerBook(BOOK_IDS.second)]),
      relationships: [
        relationship([
          bookState("s-1", { bookId: BOOK_IDS.first }),
          bookState("s-2", { bookId: BOOK_IDS.second }),
        ]),
        relationship([bookState("s-3", { bookId: BOOK_IDS.first })]),
      ],
    });

    expect(result).toEqual({ bookStateCount: 3, relationshipCount: 2 });
  });

  it("counts only the state of the direct book in a direct context", () => {
    const result = countReaderSafeRelationships({
      context: directContext(BOOK_IDS.first, [
        readerBook(BOOK_IDS.first),
        readerBook(BOOK_IDS.second),
      ]),
      relationships: [
        relationship([
          bookState("s-1", { bookId: BOOK_IDS.first }),
          bookState("s-2", { bookId: BOOK_IDS.second }),
        ]),
      ],
    });

    expect(result).toEqual({ bookStateCount: 1, relationshipCount: 1 });
  });

  it("does not count a relationship that has no state in the direct book", () => {
    const result = countReaderSafeRelationships({
      context: directContext(BOOK_IDS.first, [
        readerBook(BOOK_IDS.first),
        readerBook(BOOK_IDS.second),
      ]),
      relationships: [relationship([bookState("s-2", { bookId: BOOK_IDS.second })])],
    });

    expect(result).toEqual({ bookStateCount: 0, relationshipCount: 0 });
  });

  it("skips a state hidden as a spoiler but still counts the relationship through its visible state", () => {
    const result = countReaderSafeRelationships({
      context: globalContext([readerBook(BOOK_IDS.first), readerBook(BOOK_IDS.second)]),
      relationships: [
        relationship([
          bookState("s-1", { bookId: BOOK_IDS.first }),
          bookState("s-2", { bookId: BOOK_IDS.second, hideRelationshipAsSpoiler: true }),
        ]),
      ],
    });

    expect(result).toEqual({ bookStateCount: 1, relationshipCount: 1 });
  });

  it("does not count a relationship whose only state is hidden as a spoiler", () => {
    const result = countReaderSafeRelationships({
      context: globalContext([readerBook(BOOK_IDS.first)]),
      relationships: [relationship([bookState("s-1", { hideRelationshipAsSpoiler: true })])],
    });

    expect(result).toEqual({ bookStateCount: 0, relationshipCount: 0 });
  });

  it("skips a state introduced at a page the reader has not reached", () => {
    const result = countReaderSafeRelationships({
      context: globalContext([
        readerBook(BOOK_IDS.first),
        readerBook(BOOK_IDS.unread, { kind: "unknown" }),
      ]),
      relationships: [
        relationship([
          bookState("s-1", { bookId: BOOK_IDS.first }),
          bookState("s-2", { bookId: BOOK_IDS.unread, introducedPage: 120 }),
        ]),
      ],
    });

    expect(result).toEqual({ bookStateCount: 1, relationshipCount: 1 });
  });

  it("skips a state whose book is outside the reader context", () => {
    const result = countReaderSafeRelationships({
      context: globalContext([readerBook(BOOK_IDS.first)]),
      relationships: [relationship([bookState("s-1", { bookId: BOOK_IDS.second })])],
    });

    expect(result).toEqual({ bookStateCount: 0, relationshipCount: 0 });
  });

  it("counts a relationship without any book state but adds no states for it", () => {
    const result = countReaderSafeRelationships({
      context: globalContext([readerBook(BOOK_IDS.first)]),
      relationships: [relationship([])],
    });

    expect(result).toEqual({ bookStateCount: 0, relationshipCount: 1 });
  });

  it("returns zero counts for no relationships", () => {
    const result = countReaderSafeRelationships({
      context: globalContext([readerBook(BOOK_IDS.first)]),
      relationships: [],
    });

    expect(result).toEqual({ bookStateCount: 0, relationshipCount: 0 });
  });
});

describe("stateBookIdsOf", () => {
  it("lists each book that carries a state once", () => {
    const ids = stateBookIdsOf([
      relationship([
        bookState("s-1", { bookId: BOOK_IDS.first }),
        bookState("s-2", { bookId: BOOK_IDS.second }),
      ]),
      relationship([bookState("s-3", { bookId: BOOK_IDS.first })]),
    ]);

    expect([...ids].sort()).toEqual([BOOK_IDS.first, BOOK_IDS.second]);
  });
});

describe("deletionRemovalScope", () => {
  it("keeps every removal count and drops the consent descriptors", () => {
    const scope = deletionRemovalScope({
      aliasCount: 1,
      appearanceCount: 2,
      expectedImpact: "fingerprint",
      factCount: 3,
      formCount: 4,
      groupCount: 5,
      hiddenScope: "included_uncounted",
      relationshipBookStateCount: 6,
      relationshipCount: 7,
      roleCount: 8,
      tagCount: 9,
      theoryCount: 10,
      unlinkedNoteCount: 11,
    });

    expect(scope).toEqual({
      aliasCount: 1,
      appearanceCount: 2,
      factCount: 3,
      formCount: 4,
      groupCount: 5,
      relationshipBookStateCount: 6,
      relationshipCount: 7,
      roleCount: 8,
      tagCount: 9,
      theoryCount: 10,
      unlinkedNoteCount: 11,
    });
  });
});

describe("unlinkRemovalScope", () => {
  it("keeps the removed counts and drops the consent descriptors and the retained relationship states", () => {
    const scope = unlinkRemovalScope({
      aliasCount: 1,
      expectedImpact: "fingerprint",
      factCount: 2,
      hiddenScope: "included_uncounted",
      retainedRelationshipBookStateCount: 3,
      roleCount: 4,
      unlinkedNoteCount: 5,
    });

    expect(scope).toEqual({ aliasCount: 1, factCount: 2, roleCount: 4, unlinkedNoteCount: 5 });
  });
});
