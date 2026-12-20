import type {
  BookCharacterRosterItem,
  BookCharacterUnlinkPreview,
  CharacterDetailsView,
  CreateCharacterInBook,
  Paginator,
} from "@app/shared";

import {
  BookCharacterDetailsQuerySchema,
  BookCharacterImportanceSchema,
  BookCharactersQuerySchema,
  BookCharactersSortSchema,
  CreateCharacterInBookSchema,
  UnlinkBookCharacterQuerySchema,
  UpdateBookCharacterSchema,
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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import type { AuthenticatedUser } from "../../auth/index.js";

import { HTTP_STATUS } from "../../../core/http-status.js";
import { ZodBodyPipe } from "../../../core/pipes/zod-body.pipe.js";
import { ZodQueryPipe } from "../../../core/pipes/zod-query.pipe.js";
import { MUTATION_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { BookCharactersService } from "../application/book-characters.service.js";
import { BookCharacterDetailsQueryDto } from "./input-dto/book-character-details-query.input-dto.js";
import { BookCharactersQueryDto } from "./input-dto/book-characters-query.input-dto.js";
import { CreateCharacterInBookInputDto } from "./input-dto/create-character-in-book.input-dto.js";
import { UnlinkBookCharacterQueryDto } from "./input-dto/unlink-book-character-query.input-dto.js";
import { UpdateBookCharacterInputDto } from "./input-dto/update-book-character.input-dto.js";
import { BookCharacterUnlinkPreviewDto } from "./view-dto/book-character-unlink-preview.view-dto.js";
import { CharacterDetailsViewDto } from "./view-dto/character-details.view-dto.js";
import { PaginatedBookCharacterRosterDto } from "./view-dto/paginated-book-character-roster.view-dto.js";

@ApiTags("characters")
@Controller("api/books/:bookId/characters")
@JwtProtected()
export class BookCharactersController {
  constructor(private readonly bookCharactersService: BookCharactersService) {}

  @ApiNotFoundResponse({ description: "Book or context book not found" })
  @ApiOkResponse({
    description: "The roster of the book's characters within the series reading context",
    type: PaginatedBookCharacterRosterDto,
  })
  @ApiOperation({ summary: "List the current user's characters for a book" })
  @ApiParam({ description: "Book id", name: "bookId" })
  @ApiQuery({ name: "search", required: false })
  @ApiQuery({ enum: BookCharactersSortSchema.options, name: "sort", required: false })
  @ApiQuery({
    description: "Comma-separated or repeated importance values, matched with OR",
    enum: BookCharacterImportanceSchema.options,
    isArray: true,
    name: "importance",
    required: false,
  })
  @ApiQuery({ enum: ["true", "false"], name: "favoritesOnly", required: false })
  @ApiQuery({ enum: ["true", "false"], name: "povOnly", required: false })
  @ApiQuery({ name: "pageNumber", required: false })
  @ApiQuery({ name: "pageSize", required: false })
  @ApiQuery({ name: "contextBookId", required: false })
  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Query(new ZodQueryPipe(BookCharactersQuerySchema)) query: BookCharactersQueryDto,
  ): Promise<Paginator<BookCharacterRosterItem>> {
    return this.bookCharactersService.listBookRoster({ bookId, query, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: CreateCharacterInBookInputDto })
  @ApiConflictResponse({ description: "Character is already linked to this book" })
  @ApiCreatedResponse({
    description: "The linked character with its book appearance",
    type: CharacterDetailsViewDto,
  })
  @ApiNotFoundResponse({ description: "Book, character or media not found" })
  @ApiOperation({ summary: "Add a new or existing character to a book" })
  @ApiParam({ description: "Book id", name: "bookId" })
  @Post()
  @Throttle(MUTATION_THROTTLE)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Body(new ZodBodyPipe(CreateCharacterInBookSchema)) body: CreateCharacterInBook,
  ): Promise<CharacterDetailsView> {
    return this.bookCharactersService.createInBook({ bookId, input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiNotFoundResponse({ description: "Book or character not found" })
  @ApiOkResponse({
    description:
      "The character within the book's reading context. Spoiler values stay masked unless named in revealFieldIds",
    type: CharacterDetailsViewDto,
  })
  @ApiOperation({ summary: "Get a character with its appearance in a book" })
  @ApiParam({ description: "Book id", name: "bookId" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @ApiQuery({ name: "revealFieldIds", required: false })
  @Get(":characterId")
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Query(new ZodQueryPipe(BookCharacterDetailsQuerySchema)) query: BookCharacterDetailsQueryDto,
  ): Promise<CharacterDetailsView> {
    return this.bookCharactersService.getBookCharacterDetails({
      bookId,
      characterId,
      query,
      userId: user.id,
    });
  }

  @ApiBadRequestResponse({ description: "Validation failed or a global field was sent" })
  @ApiBody({ type: UpdateBookCharacterInputDto })
  @ApiNotFoundResponse({ description: "Book, character, media or tag not found" })
  @ApiOkResponse({
    description: "The character combined with its updated book appearance",
    type: CharacterDetailsViewDto,
  })
  @ApiOperation({
    summary: "Update a character's book profile, roles, book-scoped aliases and tags",
  })
  @ApiParam({ description: "Book id", name: "bookId" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @Patch(":characterId")
  @Throttle(MUTATION_THROTTLE)
  updateInBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Body(new ZodBodyPipe(UpdateBookCharacterSchema)) body: UpdateBookCharacterInputDto,
  ): Promise<CharacterDetailsView> {
    return this.bookCharactersService.updateBook({
      bookId,
      characterId,
      input: body,
      userId: user.id,
    });
  }

  @ApiNotFoundResponse({ description: "Book or character not found" })
  @ApiOkResponse({
    description:
      "Reader-safe counts of what unlinking removes from this book (facts, roles, book aliases, note links) and the relationship book states it keeps, with the expectedImpact fingerprint of those counts. Spoiler-marked items and items under a trashed book or series are removed too but never counted",
    type: BookCharacterUnlinkPreviewDto,
  })
  @ApiOperation({ summary: "Preview the impact of unlinking a character from a book" })
  @ApiParam({ description: "Book id", name: "bookId" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @Get(":characterId/unlink-preview")
  unlinkPreview(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("characterId", ParseUUIDPipe) characterId: string,
  ): Promise<BookCharacterUnlinkPreview> {
    return this.bookCharactersService.unlinkPreview({ bookId, characterId, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "expectedImpact is malformed" })
  @ApiConflictResponse({
    description:
      "character_impact_changed: the reader-safe unlink impact no longer matches expectedImpact, or expectedImpact is missing while the unlink removes counted items, details.preview carries the fresh unlink preview",
  })
  @ApiNoContentResponse({ description: "The character was unlinked from the book" })
  @ApiNotFoundResponse({ description: "Book or character not found" })
  @ApiOperation({ summary: "Unlink a character from a book, keeping the global profile" })
  @ApiParam({ description: "Book id", name: "bookId" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @ApiQuery({
    description:
      "The expectedImpact fingerprint from the unlink preview, required whenever the preview counts anything the unlink removes",
    name: "expectedImpact",
    required: false,
  })
  @Delete(":characterId")
  @HttpCode(HTTP_STATUS.NO_CONTENT)
  @Throttle(MUTATION_THROTTLE)
  unlink(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Query(new ZodQueryPipe(UnlinkBookCharacterQuerySchema)) query: UnlinkBookCharacterQueryDto,
  ): Promise<void> {
    return this.bookCharactersService.unlink({
      bookId,
      characterId,
      expectedImpact: query.expectedImpact,
      userId: user.id,
    });
  }
}
