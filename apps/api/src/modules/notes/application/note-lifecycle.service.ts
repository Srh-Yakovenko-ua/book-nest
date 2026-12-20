import type { NoteDeletionResult, PaginatedTrashedNotes, TrashedNotesQuery } from "@app/shared";

import { NOTE_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import { type HttpError, NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { parseRestoreGeneration, toRestoreMissError } from "../../../core/trash-restore.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { toTrashedNoteView } from "../domain/trashed-note.mapper.js";
import { NotesRepository } from "../infrastructure/notes.repository.js";
import { NotePurgeScheduler } from "./note-purge.scheduler.js";

const NOTE_NOT_FOUND_MESSAGE = "Note not found";

@Injectable()
export class NoteLifecycleService {
  constructor(
    private readonly notesRepository: NotesRepository,
    private readonly purgeScheduler: NotePurgeScheduler,
  ) {}

  async listTrash({
    query,
    userId,
  }: {
    query: TrashedNotesQuery;
    userId: string;
  }): Promise<PaginatedTrashedNotes> {
    const { skip, take } = pageSlice(query);
    const [rows, totalCount] = await Promise.all([
      this.notesRepository.listTrashed({ skip, take, userId }),
      this.notesRepository.countTrashed({ userId }),
    ]);

    return buildPaginator({
      items: rows.map(toTrashedNoteView),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async purge({ noteId, userId }: { noteId: string; userId: string }): Promise<void> {
    const note = await this.notesRepository.findForPurge({ noteId, userId });
    if (note === null || note.deletedAt === null) {
      return;
    }

    await this.notesRepository.hardDeleteIfTrashed({
      noteId,
      now: new Date(),
      userId,
    });
  }

  async restore({
    expectedDeletedAt,
    noteId,
    userId,
  }: {
    expectedDeletedAt?: string;
    noteId: string;
    userId: string;
  }): Promise<void> {
    const generation = parseRestoreGeneration(expectedDeletedAt);
    const restored = await this.notesRepository.restore({
      expectedDeletedAt: generation,
      noteId,
      userId,
    });
    if (restored === 0) {
      throw await this.restoreMissError({ generation, noteId, userId });
    }

    await this.purgeScheduler.cancel(noteId);
  }

  async softDelete({
    noteId,
    userId,
  }: {
    noteId: string;
    userId: string;
  }): Promise<NoteDeletionResult> {
    const stamp = TRASH_RETENTION.stamp();
    const affected = await this.notesRepository.softDelete({ noteId, stamp, userId });
    if (affected === 0) {
      throw new NotFoundError(NOTE_NOT_FOUND_MESSAGE, { code: NOTE_ERROR_CODES.noteNotFound });
    }

    await this.purgeScheduler.schedule({ noteId, userId });

    return {
      deletedAt: stamp.deletedAt.toISOString(),
      noteId,
      purgeAt: stamp.purgeAt.toISOString(),
    };
  }

  private async restoreMissError({
    generation,
    noteId,
    userId,
  }: {
    generation: Date | undefined;
    noteId: string;
    userId: string;
  }): Promise<HttpError> {
    if (generation === undefined) {
      return new NotFoundError(NOTE_NOT_FOUND_MESSAGE, { code: NOTE_ERROR_CODES.noteNotFound });
    }
    const row = await this.notesRepository.findDeletionState({ noteId, userId });
    return toRestoreMissError({
      expectedDeletedAt: generation,
      state:
        row === null
          ? null
          : {
              deletedAt: row.deletedAt,
              isParentActive:
                (row.book?.deletedAt ?? null) === null && (row.series?.deletedAt ?? null) === null,
            },
    });
  }
}
