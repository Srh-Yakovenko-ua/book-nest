import type {
  BookNotesQuery,
  CreateNoteInput,
  CreateSeriesNoteInput,
  EntityNotesView,
  NoteCategory,
  NoteView,
  Nullable,
  Paginator,
  SeriesNotesQuery,
  UpdateNoteInput,
} from "@app/shared";

import {
  NOTE_ERROR_CODES,
  NOTE_INPUT_LIMITS,
  NoteCategorySchema,
  NoteEntityTypeSchema,
} from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { isForeignKeyConstraintError } from "../../../core/prisma-errors.js";
import { BookAccessService } from "../../books/index.js";
import { MediaService } from "../../media/index.js";
import { SeriesService } from "../../series/index.js";
import {
  hasLinkChanges,
  type NoteCharacterLinkPlan,
  planNoteCharacterLinks,
} from "../domain/note-characters.js";
import { emptyToNull, resolveCustomCategory, touchesNoteContent } from "../domain/note-fields.js";
import { resolveNoteViewMedia, toNoteView } from "../domain/note.mapper.js";
import {
  type CreateNoteData,
  NotesRepository,
  type NoteWithEntity,
  type UpdateNoteFields,
} from "../infrastructure/notes.repository.js";
import { BookNotesReaderSafetyResolver } from "./book-notes-reader-safety.resolver.js";
import { toBookNotesDataset, toSeriesNotesDataset } from "./note-archive-dataset.js";

type SeriesNoteCreateInput = CreateSeriesNoteInput & { characterIds?: unknown };

@Injectable()
export class NotesService {
  constructor(
    private readonly notesRepository: NotesRepository,
    private readonly bookAccess: BookAccessService,
    private readonly seriesService: SeriesService,
    private readonly mediaService: MediaService,
    private readonly transactionRunner: TransactionRunner,
    private readonly readerSafetyResolver: BookNotesReaderSafetyResolver,
  ) {}

  async createBookNote(userId: string, bookId: string, input: CreateNoteInput): Promise<NoteView> {
    await this.assertBookOwned(userId, bookId);
    const category = input.category ?? null;
    const characterIds = input.characterIds ?? [];

    const data: CreateNoteData = {
      bookCharacterIds: [],
      bookId,
      category,
      chapter: emptyToNull(input.chapter),
      customCategory: resolveCustomCategory({ category, customCategory: input.customCategory }),
      entityType: "book",
      isFavorite: input.isFavorite,
      isPinned: input.isPinned,
      isSpoiler: input.isSpoiler,
      page: input.page ?? null,
      seriesId: null,
      text: input.text,
      title: emptyToNull(input.title),
      userId,
    };

    if (characterIds.length === 0) {
      return this.toView(await this.notesRepository.create(data));
    }

    const created = await this.transactionRunner.run(async (tx) => {
      await this.notesRepository.acquireCharacterLinksGuard({ noteId: null, userId }, tx);
      const bookCharacterIds = await this.resolveBookCharacterIds(
        { bookId, characterIds, userId },
        tx,
      );
      return guardCharacterLinkConflict(() =>
        this.notesRepository.create({ ...data, bookCharacterIds }, tx),
      );
    });
    return this.toView(created);
  }

  async createSeriesNote(
    userId: string,
    seriesId: string,
    input: SeriesNoteCreateInput,
  ): Promise<NoteView> {
    if (input.characterIds !== undefined) {
      throw seriesCharactersUnsupportedError();
    }
    await this.assertSeriesOwned(userId, seriesId);
    const category = input.category ?? null;

    const created = await this.notesRepository.create({
      bookCharacterIds: [],
      bookId: null,
      category,
      chapter: null,
      customCategory: resolveCustomCategory({ category, customCategory: input.customCategory }),
      entityType: "series",
      isFavorite: input.isFavorite,
      isPinned: input.isPinned,
      isSpoiler: input.isSpoiler,
      page: null,
      seriesId,
      text: input.text,
      title: emptyToNull(input.title),
      userId,
    });

    return this.toView(created);
  }

  async editNote(userId: string, noteId: string, input: UpdateNoteInput): Promise<NoteView> {
    const { characterIds } = input;
    if (characterIds === undefined) {
      const current = await this.findOwnedNote({ noteId, userId });
      const fields = this.buildUpdateFields({ current, input, linksChanged: false });
      return this.toView(await this.notesRepository.update({ fields, noteId, userId }));
    }

    const updated = await this.transactionRunner.run(async (tx) => {
      await this.notesRepository.acquireCharacterLinksGuard({ noteId, userId }, tx);
      const current = await this.findOwnedNote({ noteId, userId }, tx);
      const bookId = current.entityType === NoteEntityTypeSchema.enum.book ? current.bookId : null;
      if (bookId === null) {
        throw seriesCharactersUnsupportedError();
      }

      const characterLinks = await this.planCharacterLinks(
        { bookId, characterIds, noteId, userId },
        tx,
      );
      const fields = this.buildUpdateFields({
        current,
        input,
        linksChanged: hasLinkChanges(characterLinks),
      });
      return guardCharacterLinkConflict(() =>
        this.notesRepository.update({ characterLinks, fields, noteId, userId }, tx),
      );
    });
    return this.toView(updated);
  }

  async listBookArchive({
    query,
    userId,
  }: {
    query: BookNotesQuery;
    userId: string;
  }): Promise<Paginator<NoteView>> {
    const readerSafety = await this.readerSafetyResolver.resolve({ query, userId });
    const selection = {
      dataset: toBookNotesDataset({ query, readerSafety, userId }),
      quickFilter: query.filter,
    };

    const [items, totalCount] = await Promise.all([
      this.notesRepository.listBookArchive({
        ...selection,
        sort: query.sort,
        ...pageSlice({ pageNumber: query.pageNumber, pageSize: query.pageSize }),
      }),
      this.notesRepository.countBookArchive(selection),
    ]);

    return this.toPaginator({ items, query, totalCount });
  }

  async listBookNotes(userId: string, bookId: string): Promise<EntityNotesView> {
    await this.assertBookOwned(userId, bookId);
    const notes = await this.notesRepository.listByBook(userId, bookId);
    return { notes: notes.map((note) => this.toView(note)), totalCount: notes.length };
  }

  async listSeriesArchive({
    query,
    userId,
  }: {
    query: SeriesNotesQuery;
    userId: string;
  }): Promise<Paginator<NoteView>> {
    const selection = {
      dataset: toSeriesNotesDataset({ query, userId }),
      quickFilter: query.filter,
    };

    const [items, totalCount] = await Promise.all([
      this.notesRepository.listSeriesArchive({
        ...selection,
        sort: query.sort,
        ...pageSlice({ pageNumber: query.pageNumber, pageSize: query.pageSize }),
      }),
      this.notesRepository.countSeriesArchive(selection),
    ]);

    return this.toPaginator({ items, query, totalCount });
  }

  async listSeriesNotes(userId: string, seriesId: string): Promise<EntityNotesView> {
    await this.assertSeriesOwned(userId, seriesId);
    const notes = await this.notesRepository.listBySeries(userId, seriesId);
    return { notes: notes.map((note) => this.toView(note)), totalCount: notes.length };
  }

  private async assertBookOwned(userId: string, bookId: string): Promise<void> {
    await this.bookAccess.assertOwned({
      bookId,
      notFoundCode: NOTE_ERROR_CODES.bookNotFound,
      userId,
    });
  }

  private async assertSeriesOwned(userId: string, seriesId: string): Promise<void> {
    const owned = await this.seriesService.existsOwned({ seriesId, userId });
    if (!owned) {
      throw new NotFoundError("Series not found", { code: NOTE_ERROR_CODES.seriesNotFound });
    }
  }

  private buildUpdateFields({
    current,
    input,
    linksChanged,
  }: {
    current: NoteWithEntity;
    input: UpdateNoteInput;
    linksChanged: boolean;
  }): UpdateNoteFields {
    if (current.entityType === NoteEntityTypeSchema.enum.series) {
      assertNoSeriesNoteLocation(input);
    }

    const fields: UpdateNoteFields = {};

    if (input.text !== undefined) {
      fields.text = input.text;
    }
    if (input.isFavorite !== undefined) {
      fields.isFavorite = input.isFavorite;
    }
    if (input.isPinned !== undefined) {
      fields.isPinned = input.isPinned;
    }
    if (input.isSpoiler !== undefined) {
      fields.isSpoiler = input.isSpoiler;
    }
    if (input.page !== undefined) {
      fields.page = input.page;
    }
    if (input.chapter !== undefined) {
      fields.chapter = emptyToNull(input.chapter);
    }
    if (input.title !== undefined) {
      fields.title = emptyToNull(input.title);
    }

    if (input.category !== undefined || input.customCategory !== undefined) {
      const category =
        input.category !== undefined ? input.category : parseCategory(current.category);
      const customCategory =
        input.customCategory !== undefined ? input.customCategory : current.customCategory;

      if (input.category !== undefined) {
        fields.category = input.category;
      }
      fields.customCategory = resolveCustomCategory({ category, customCategory });
    }

    if (!touchesNoteContent({ input, linksChanged })) {
      fields.updatedAt = current.updatedAt;
    } else if (linksChanged) {
      fields.updatedAt = new Date();
    }

    return fields;
  }

  private async findOwnedNote(
    { noteId, userId }: { noteId: string; userId: string },
    client?: Prisma.TransactionClient,
  ): Promise<NoteWithEntity> {
    const current = await this.notesRepository.findOwnedById(userId, noteId, client);
    if (current === null) {
      throw new NotFoundError("Note not found", { code: NOTE_ERROR_CODES.noteNotFound });
    }
    return current;
  }

  private async planCharacterLinks(
    {
      bookId,
      characterIds,
      noteId,
      userId,
    }: { bookId: string; characterIds: string[]; noteId: string; userId: string },
    tx: Prisma.TransactionClient,
  ): Promise<NoteCharacterLinkPlan> {
    const requestedBookCharacterIds = await this.resolveBookCharacterIds(
      { bookId, characterIds, userId },
      tx,
    );
    const plan = planNoteCharacterLinks({
      current: await this.notesRepository.listCharacterLinks(noteId, tx),
      requestedBookCharacterIds,
    });
    if (plan.totalLinks > NOTE_INPUT_LIMITS.charactersMax) {
      throw new BadRequestError("A note links too many characters", {
        code: NOTE_ERROR_CODES.charactersLimitExceeded,
      });
    }
    return plan;
  }

  private async resolveBookCharacterIds(
    { bookId, characterIds, userId }: { bookId: string; characterIds: string[]; userId: string },
    tx: Prisma.TransactionClient,
  ): Promise<string[]> {
    if (characterIds.length === 0) {
      return [];
    }
    const bookCharacterIds = await this.notesRepository.findLinkableBookCharacterIds(
      { bookId, characterIds, userId },
      tx,
    );
    if (bookCharacterIds.length !== characterIds.length) {
      throw new BadRequestError("Every character must appear in the note book", {
        code: NOTE_ERROR_CODES.characterUnavailable,
      });
    }
    return bookCharacterIds;
  }

  private toPaginator({
    items,
    query,
    totalCount,
  }: {
    items: NoteWithEntity[];
    query: { pageNumber: number; pageSize: number };
    totalCount: number;
  }): Paginator<NoteView> {
    return buildPaginator({
      items: items.map((note) => this.toView(note)),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  private toView(note: NoteWithEntity): NoteView {
    const media = resolveNoteViewMedia({
      buildMedia: (asset) => this.mediaService.buildViewOrNull(asset),
      note,
    });
    return toNoteView(note, media);
  }
}

function assertNoSeriesNoteLocation(input: UpdateNoteInput): void {
  const addsPage = input.page !== undefined && input.page !== null;
  const addsChapter = input.chapter !== undefined && emptyToNull(input.chapter) !== null;
  if (addsPage || addsChapter) {
    throw new BadRequestError("Series notes cannot have a page or chapter", {
      code: NOTE_ERROR_CODES.seriesNoteLocationUnsupported,
    });
  }
}

async function guardCharacterLinkConflict<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isForeignKeyConstraintError(error)) {
      throw new ConflictError("A linked character changed while saving the note", {
        code: NOTE_ERROR_CODES.characterUnavailable,
      });
    }
    throw error;
  }
}

function parseCategory(value: Nullable<string>): Nullable<NoteCategory> {
  return value === null ? null : NoteCategorySchema.parse(value);
}

function seriesCharactersUnsupportedError(): BadRequestError {
  return new BadRequestError("Series notes cannot link characters", {
    code: NOTE_ERROR_CODES.seriesCharactersUnsupported,
  });
}
