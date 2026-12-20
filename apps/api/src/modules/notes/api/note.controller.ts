import type { EntityNotesView, NoteDeletionResult, NoteView } from "@app/shared";

import {
  CreateNoteInputSchema,
  RestoreTrashItemQuerySchema,
  UpdateNoteInputSchema,
} from "@app/shared";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import type { AuthenticatedUser } from "../../auth/index.js";

import { HTTP_STATUS } from "../../../core/http-status.js";
import { ZodBodyPipe } from "../../../core/pipes/zod-body.pipe.js";
import { ZodQueryPipe } from "../../../core/pipes/zod-query.pipe.js";
import { MUTATION_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { ApiTrashRestore, RestoreTrashItemQueryDto } from "../../trash/index.js";
import { NoteLifecycleService } from "../application/note-lifecycle.service.js";
import { NotesService } from "../application/notes.service.js";
import { CreateNoteInputDto } from "./input-dto/create-note.input-dto.js";
import {
  CreateSeriesNoteInputDto,
  CreateSeriesNoteRequestSchema,
} from "./input-dto/create-series-note.input-dto.js";
import { UpdateNoteInputDto } from "./input-dto/update-note.input-dto.js";
import { EntityNotesViewDto } from "./view-dto/entity-notes.view-dto.js";
import { NoteDeletionResultDto } from "./view-dto/note-deletion-result.view-dto.js";
import { NoteViewDto } from "./view-dto/note.view-dto.js";

@ApiTags("notes")
@Controller()
@JwtProtected()
export class NoteController {
  constructor(
    private readonly notesService: NotesService,
    private readonly lifecycleService: NoteLifecycleService,
  ) {}

  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOkResponse({
    description: "The book's notes ordered pinned, then page, then newest",
    type: EntityNotesViewDto,
  })
  @ApiOperation({ summary: "List the current user's notes for a book" })
  @ApiParam({ description: "Book id", name: "id" })
  @Get("api/books/:id/notes")
  listBookNotes(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<EntityNotesView> {
    return this.notesService.listBookNotes(user.id, id);
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: CreateNoteInputDto })
  @ApiCreatedResponse({ description: "The created note", type: NoteViewDto })
  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOperation({ summary: "Create a note for a book" })
  @ApiParam({ description: "Book id", name: "id" })
  @Post("api/books/:id/notes")
  @Throttle(MUTATION_THROTTLE)
  createBookNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodBodyPipe(CreateNoteInputSchema)) body: CreateNoteInputDto,
  ): Promise<NoteView> {
    return this.notesService.createBookNote(user.id, id, body);
  }

  @ApiNotFoundResponse({ description: "Series not found" })
  @ApiOkResponse({
    description: "The series' notes ordered pinned, then recently updated, then newest",
    type: EntityNotesViewDto,
  })
  @ApiOperation({ summary: "List the current user's notes for a series" })
  @ApiParam({ description: "Series id", name: "id" })
  @Get("api/series/:id/notes")
  listSeriesNotes(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<EntityNotesView> {
    return this.notesService.listSeriesNotes(user.id, id);
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: CreateSeriesNoteInputDto })
  @ApiCreatedResponse({ description: "The created note", type: NoteViewDto })
  @ApiNotFoundResponse({ description: "Series not found" })
  @ApiOperation({ summary: "Create a note for a series" })
  @ApiParam({ description: "Series id", name: "id" })
  @Post("api/series/:id/notes")
  @Throttle(MUTATION_THROTTLE)
  createSeriesNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodBodyPipe(CreateSeriesNoteRequestSchema)) body: CreateSeriesNoteInputDto,
  ): Promise<NoteView> {
    return this.notesService.createSeriesNote(user.id, id, body);
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: UpdateNoteInputDto })
  @ApiNotFoundResponse({ description: "Note not found" })
  @ApiOkResponse({ description: "The updated note", type: NoteViewDto })
  @ApiOperation({
    summary: "Update fields of a note, including spoiler, favorite and pinned state",
  })
  @ApiParam({ description: "Note id", name: "noteId" })
  @Patch("api/notes/:noteId")
  @Throttle(MUTATION_THROTTLE)
  editNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("noteId", ParseUUIDPipe) noteId: string,
    @Body(new ZodBodyPipe(UpdateNoteInputSchema)) body: UpdateNoteInputDto,
  ): Promise<NoteView> {
    return this.notesService.editNote(user.id, noteId, body);
  }

  @ApiNotFoundResponse({ description: "Note not found" })
  @ApiOkResponse({
    description: "The note was moved to the trash and scheduled for purge",
    type: NoteDeletionResultDto,
  })
  @ApiOperation({ summary: "Move a note to the trash" })
  @ApiParam({ description: "Note id", name: "noteId" })
  @Delete("api/notes/:noteId")
  @Throttle(MUTATION_THROTTLE)
  deleteNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("noteId", ParseUUIDPipe) noteId: string,
  ): Promise<NoteDeletionResult> {
    return this.lifecycleService.softDelete({ noteId, userId: user.id });
  }

  @ApiNoContentResponse({ description: "The note was restored" })
  @ApiNotFoundResponse({ description: "Note not found in the trash" })
  @ApiOperation({ summary: "Restore a note from the trash" })
  @ApiParam({ description: "Note id", name: "noteId" })
  @ApiTrashRestore()
  @HttpCode(HTTP_STATUS.NO_CONTENT)
  @Post("api/notes/:noteId/restore")
  @Throttle(MUTATION_THROTTLE)
  restoreNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("noteId", ParseUUIDPipe) noteId: string,
    @Query(new ZodQueryPipe(RestoreTrashItemQuerySchema)) query: RestoreTrashItemQueryDto,
  ): Promise<void> {
    return this.lifecycleService.restore({
      expectedDeletedAt: query.expectedDeletedAt,
      noteId,
      userId: user.id,
    });
  }
}
