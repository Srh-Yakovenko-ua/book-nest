import { BookNoteSearchScopeSchema } from "@app/shared";
import { Injectable } from "@nestjs/common";

import { NotesFacetsRepository } from "../infrastructure/notes-facets.repository.js";
import { toBookNotesDataset } from "./note-archive-dataset.js";

export type BookNoteCount = {
  bookId: string;
  count: number;
};

@Injectable()
export class BookNoteCountsService {
  constructor(private readonly facetsRepository: NotesFacetsRepository) {}

  async countCharacterNotesByBook({
    bookIds,
    characterId,
    userId,
  }: {
    bookIds: string[];
    characterId: string;
    userId: string;
  }): Promise<BookNoteCount[]> {
    if (bookIds.length === 0) {
      return [];
    }
    const counts = await this.facetsRepository.bookNoteCounts(
      toBookNotesDataset({
        query: {
          book: bookIds,
          contextCharacterId: characterId,
          searchIn: BookNoteSearchScopeSchema.enum.notes_and_book,
        },
        userId,
      }),
    );
    return counts.map(({ count, entityId }) => ({ bookId: entityId, count }));
  }
}
