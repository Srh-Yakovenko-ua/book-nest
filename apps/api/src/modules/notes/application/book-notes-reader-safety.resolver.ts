import type { BookNotesFacetsQuery } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { BookNotesReaderSafety } from "../infrastructure/book-notes-where.js";

import { collectReaderSafeSeriesIds, resolveReaderSafeBookRules } from "../../characters/index.js";
import { BOOK_NOTES_READER_SAFETY_OFF } from "../infrastructure/book-notes-where.js";
import { NoteReaderBooksRepository } from "../infrastructure/note-reader-books.repository.js";

@Injectable()
export class BookNotesReaderSafetyResolver {
  constructor(private readonly readerBooksRepository: NoteReaderBooksRepository) {}

  async resolve({
    query,
    userId,
  }: {
    query: Pick<BookNotesFacetsQuery, "contextCharacterId" | "readerSafe">;
    userId: string;
  }): Promise<BookNotesReaderSafety> {
    if (query.readerSafe !== true) {
      return BOOK_NOTES_READER_SAFETY_OFF;
    }
    if (query.contextCharacterId === undefined) {
      return { kind: "on", rules: new Map() };
    }
    const books = await this.readerBooksRepository.listCharacterReaderBooks({
      characterId: query.contextCharacterId,
      userId,
    });
    const seriesMembers = await this.readerBooksRepository.listSeriesWindowMembers({
      seriesIds: collectReaderSafeSeriesIds(books),
      userId,
    });
    return { kind: "on", rules: resolveReaderSafeBookRules({ books, seriesMembers }) };
  }
}
