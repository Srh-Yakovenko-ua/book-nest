import { describe, expect, it, vi } from "vitest";

import type { NotesFacetsRepository } from "../../notes/infrastructure/notes-facets.repository.js";
import type { CharacterFactsRepository } from "../infrastructure/character-facts.repository.js";
import type { CharacterRelationshipsListRepository } from "../infrastructure/character-relationships-list.repository.js";
import type { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";
import type { CharactersRepository } from "../infrastructure/characters.repository.js";
import type { CharacterAccessAsserter } from "./character-access.asserter.js";

import { fakeOf } from "../../../test/fake.js";
import { TEST_IDS } from "../../../test/ids.js";
import { BookNoteCountsService } from "../../notes/index.js";
import { CharacterExploreSummaryService } from "./character-explore-summary.service.js";
import { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

const CHARACTER_ID = "66666666-6666-4666-8666-666666666666";

function appearanceIdOf(bookId: string): string {
  return `appearance-in-${bookId}`;
}

function bookIdsOf(bookCount: number): string[] {
  return Array.from({ length: bookCount }, (_, index) => `book-${index + 1}`);
}

function createService(bookIds: string[]) {
  const appearances = bookIds.map((bookId) => ({ bookId, id: appearanceIdOf(bookId) }));
  const factCounts = appearances.map(({ id }) => ({ bookCharacterId: id, count: 3 }));
  const noteCounts = bookIds.map((bookId) => ({ count: 2, entityId: bookId, label: bookId }));
  const readerBooks = bookIds.map((bookId) => ({
    id: bookId,
    partNumber: null,
    readingProgress: null,
    readingStatus: "finished",
    seriesId: null,
    title: bookId,
  }));
  const reads = {
    bookNoteCounts: vi.fn().mockResolvedValue(noteCounts),
    countAggregateFactsByAppearance: vi.fn().mockResolvedValue(factCounts),
    countVisibleByBook: vi.fn().mockResolvedValue([]),
    findCharacterAppearances: vi.fn().mockResolvedValue(appearances),
    listOwnedReaderBooks: vi.fn().mockResolvedValue(readerBooks),
    listRelationshipsInBooks: vi.fn().mockResolvedValue([]),
  };
  const service = new CharacterExploreSummaryService(
    fakeOf<CharacterFactsRepository>({
      countAggregateFactsByAppearance: reads.countAggregateFactsByAppearance,
      findCharacterAppearances: reads.findCharacterAppearances,
    }),
    new BookNoteCountsService(
      fakeOf<NotesFacetsRepository>({ bookNoteCounts: reads.bookNoteCounts }),
    ),
    fakeOf<CharacterRelationshipsListRepository>({ countVisibleByBook: reads.countVisibleByBook }),
    fakeOf<CharacterRelationshipsRepository>({
      listRelationshipsInBooks: reads.listRelationshipsInBooks,
    }),
    new RelationshipReaderScopeResolver(
      fakeOf<CharactersRepository>({ listOwnedReaderBooks: reads.listOwnedReaderBooks }),
      fakeOf<CharacterAccessAsserter>(),
    ),
  );
  return { reads, service };
}

describe("CharacterExploreSummaryService.getSummary", () => {
  it.each([1, 4])("reads every repository once when the book count is %i", async (bookCount) => {
    const bookIds = bookIdsOf(bookCount);
    const { reads, service } = createService(bookIds);

    const { books } = await service.getSummary({
      characterId: CHARACTER_ID,
      userId: TEST_IDS.user,
    });

    expect(books.map((book) => [book.bookId, book.factsCount, book.notesCount])).toEqual(
      bookIds.map((bookId) => [bookId, 3, 2]),
    );
    expect(Object.entries(reads).map(([name, read]) => [name, read.mock.calls.length])).toEqual([
      ["bookNoteCounts", 1],
      ["countAggregateFactsByAppearance", 1],
      ["countVisibleByBook", 1],
      ["findCharacterAppearances", 1],
      ["listOwnedReaderBooks", 1],
      ["listRelationshipsInBooks", 1],
    ]);
  });
});
