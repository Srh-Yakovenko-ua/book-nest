import type {
  CharacterAppearanceBook,
  CharacterCatalogItemView,
  CharacterDeletionPreview,
  CharacterDeletionResult,
  CharacterDetailsView,
  CharacterDuplicateCandidatesView,
  CharacterFacetsView,
  CharacterOverviewView,
  Paginator,
} from "@app/shared";

import {
  CharacterBooksQuerySchema,
  CharacterDetailsQuerySchema,
  CharacterDuplicateCandidatesQuerySchema,
  CharacterFacetsQuerySchema,
  CharactersListQuerySchema,
  CreateCharacterSchema,
  DeleteCharacterQuerySchema,
  RestoreTrashItemQuerySchema,
  UpdateCharacterSchema,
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
import { MUTATION_THROTTLE, READ_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { ApiTrashRestore, RestoreTrashItemQueryDto } from "../../trash/index.js";
import { CharacterFacetsService } from "../application/character-facets.service.js";
import { CharacterLifecycleService } from "../application/character-lifecycle.service.js";
import { CharactersService } from "../application/characters.service.js";
import { CharacterBooksQueryDto } from "./input-dto/character-books-query.input-dto.js";
import { CharacterDetailsQueryDto } from "./input-dto/character-details-query.input-dto.js";
import { CharacterFacetsQueryDto } from "./input-dto/character-facets-query.input-dto.js";
import { CharactersListQueryDto } from "./input-dto/characters-list-query.input-dto.js";
import { CreateCharacterInputDto } from "./input-dto/create-character.input-dto.js";
import { DeleteCharacterQueryDto } from "./input-dto/delete-character-query.input-dto.js";
import { CharacterDuplicateCandidatesQueryDto } from "./input-dto/duplicate-candidates-query.input-dto.js";
import { UpdateCharacterInputDto } from "./input-dto/update-character.input-dto.js";
import { CharacterDeletionPreviewDto } from "./view-dto/character-deletion-preview.view-dto.js";
import { CharacterDeletionResultDto } from "./view-dto/character-deletion-result.view-dto.js";
import { CharacterDetailsViewDto } from "./view-dto/character-details.view-dto.js";
import { CharacterDuplicateCandidatesDto } from "./view-dto/character-duplicate-candidates.view-dto.js";
import { CharacterFacetsDto } from "./view-dto/character-facets.view-dto.js";
import { CharacterOverviewDto } from "./view-dto/character-overview.view-dto.js";
import { PaginatedCharacterBooksDto } from "./view-dto/paginated-character-books.view-dto.js";
import { PaginatedCharacterCatalogDto } from "./view-dto/paginated-character-catalog.view-dto.js";

@ApiTags("characters")
@Controller("api/characters")
@JwtProtected()
export class CharactersController {
  constructor(
    private readonly charactersService: CharactersService,
    private readonly lifecycleService: CharacterLifecycleService,
    private readonly facetsService: CharacterFacetsService,
  ) {}

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: CreateCharacterInputDto })
  @ApiCreatedResponse({ description: "The created character", type: CharacterDetailsViewDto })
  @ApiNotFoundResponse({ description: "Book or media not found" })
  @ApiOperation({ summary: "Create a global character, optionally with a first book appearance" })
  @Post()
  @Throttle(MUTATION_THROTTLE)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(CreateCharacterSchema)) body: CreateCharacterInputDto,
  ): Promise<CharacterDetailsView> {
    return this.charactersService.createGlobalCharacter({ input: body, userId: user.id });
  }

  @ApiOkResponse({
    description:
      "A spoiler-safe global summary list of the current user's characters, each with up to three of its active books in the canonical order",
    type: PaginatedCharacterCatalogDto,
  })
  @ApiOperation({ summary: "List the current user's characters as spoiler-safe global summaries" })
  @ApiQuery({ name: "q", required: false })
  @ApiQuery({ name: "bookId", required: false })
  @ApiQuery({ name: "seriesId", required: false })
  @ApiQuery({ name: "role", required: false })
  @ApiQuery({ name: "importance", required: false })
  @ApiQuery({ name: "speciesId", required: false })
  @ApiQuery({ name: "gender", required: false })
  @ApiQuery({ name: "attitude", required: false })
  @ApiQuery({ name: "groupId", required: false })
  @ApiQuery({ name: "tagId", required: false })
  @ApiQuery({ name: "favorite", required: false })
  @ApiQuery({ name: "hasSpoilers", required: false })
  @ApiQuery({ name: "possibleDuplicates", required: false })
  @ApiQuery({ name: "archived", required: false })
  @ApiQuery({ name: "sort", required: false })
  @ApiQuery({ name: "contextBookId", required: false })
  @ApiQuery({ name: "pageNumber", required: false })
  @ApiQuery({ name: "pageSize", required: false })
  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(CharactersListQuerySchema)) query: CharactersListQueryDto,
  ): Promise<Paginator<CharacterCatalogItemView>> {
    return this.charactersService.listGlobal({ query, userId: user.id });
  }

  @ApiOkResponse({
    description: "Spoiler-safe owner-scoped duplicate candidates for the given name and signals",
    type: CharacterDuplicateCandidatesDto,
  })
  @ApiOperation({ summary: "Find possible duplicate characters before creating a new one" })
  @ApiQuery({ name: "name", required: false })
  @ApiQuery({ name: "aliases", required: false })
  @ApiQuery({ name: "seriesId", required: false })
  @ApiQuery({ name: "characterId", required: false })
  @Get("duplicate-candidates")
  duplicateCandidates(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(CharacterDuplicateCandidatesQuerySchema))
    query: CharacterDuplicateCandidatesQueryDto,
  ): Promise<CharacterDuplicateCandidatesView> {
    return this.charactersService.duplicateCandidates({ query, userId: user.id });
  }

  @ApiOkResponse({
    description: "Owner-scoped totals and the tie-safe most frequent character of the catalog",
    type: CharacterOverviewDto,
  })
  @ApiOperation({ summary: "Get the aggregate overview of the global characters catalog" })
  @Get("overview")
  overview(@CurrentUser() user: AuthenticatedUser): Promise<CharacterOverviewView> {
    return this.charactersService.overview({ userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiNotFoundResponse({ description: "Context book not found" })
  @ApiOkResponse({
    description:
      "How many of the current user's characters each filter option would match. Every dimension is counted under all active list filters except its own selection; options with no match are omitted",
    type: CharacterFacetsDto,
  })
  @ApiOperation({ summary: "Count the characters catalog per filter option" })
  @ApiQuery({ name: "q", required: false })
  @ApiQuery({ name: "bookId", required: false })
  @ApiQuery({ name: "seriesId", required: false })
  @ApiQuery({ name: "role", required: false })
  @ApiQuery({ name: "importance", required: false })
  @ApiQuery({ name: "speciesId", required: false })
  @ApiQuery({ name: "gender", required: false })
  @ApiQuery({ name: "attitude", required: false })
  @ApiQuery({ name: "groupId", required: false })
  @ApiQuery({ name: "tagId", required: false })
  @ApiQuery({ name: "favorite", required: false })
  @ApiQuery({ name: "hasSpoilers", required: false })
  @ApiQuery({ name: "hasPersonalImpression", required: false })
  @ApiQuery({ name: "multipleBooks", required: false })
  @ApiQuery({ name: "possibleDuplicates", required: false })
  @ApiQuery({ name: "archived", required: false })
  @ApiQuery({ name: "contextBookId", required: false })
  @Get("facets")
  @Throttle(READ_THROTTLE)
  facets(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(CharacterFacetsQuerySchema)) query: CharacterFacetsQueryDto,
  ): Promise<CharacterFacetsView> {
    return this.facetsService.facets({ query, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiNotFoundResponse({ description: "Character or context book not found" })
  @ApiOkResponse({
    description:
      "The character with its appearances. Spoiler values stay masked unless named in revealFieldIds; contextBookId scopes the response to a reading context and adds that book's aliases",
    type: CharacterDetailsViewDto,
  })
  @ApiOperation({ summary: "Get a global character with its book appearances" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @ApiQuery({ name: "contextBookId", required: false })
  @ApiQuery({ name: "revealFieldIds", required: false })
  @Get(":characterId")
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Query(new ZodQueryPipe(CharacterDetailsQuerySchema)) query: CharacterDetailsQueryDto,
  ): Promise<CharacterDetailsView> {
    return this.charactersService.getCharacterDetails({ characterId, query, userId: user.id });
  }

  @ApiNotFoundResponse({ description: "Character not found" })
  @ApiOkResponse({
    description:
      "The owner's character for editing its global identity: every active appearance regardless of reading status, every global alias and form unmasked, appearance spoiler values masked as in the global view. Not a reader view: it ignores reading sources and takes no query parameters",
    type: CharacterDetailsViewDto,
  })
  @ApiOperation({ summary: "Get a global character for the owner to edit" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @Get(":characterId/edit")
  getForEdit(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
  ): Promise<CharacterDetailsView> {
    return this.charactersService.getCharacterForEdit({ characterId, userId: user.id });
  }

  @ApiNotFoundResponse({ description: "Character not found" })
  @ApiOkResponse({
    description:
      "Reader-safe counts of what a full delete would remove, spoiler-marked and not yet reached items are removed too but never counted, plus the expectedImpact fingerprint to send with the delete",
    type: CharacterDeletionPreviewDto,
  })
  @ApiOperation({ summary: "Preview the impact of deleting a character" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @Get(":characterId/deletion-preview")
  deletionPreview(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
  ): Promise<CharacterDeletionPreview> {
    return this.lifecycleService.deletionPreview({ characterId, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiNotFoundResponse({ description: "Character not found" })
  @ApiOkResponse({
    description:
      "The active books the character appears in, in the canonical order, without appearance details or spoiler fields",
    type: PaginatedCharacterBooksDto,
  })
  @ApiOperation({ summary: "List every active book a character appears in" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @ApiQuery({ name: "pageNumber", required: false })
  @ApiQuery({ name: "pageSize", required: false })
  @Get(":characterId/books")
  listBooks(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Query(new ZodQueryPipe(CharacterBooksQuerySchema)) query: CharacterBooksQueryDto,
  ): Promise<Paginator<CharacterAppearanceBook>> {
    return this.charactersService.listCharacterBooks({ characterId, query, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed or a book-scoped field was sent" })
  @ApiBody({ type: UpdateCharacterInputDto })
  @ApiNotFoundResponse({ description: "Character or media not found" })
  @ApiOkResponse({ description: "The updated character", type: CharacterDetailsViewDto })
  @ApiOperation({ summary: "Update the global fields of a character" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @Patch(":characterId")
  @Throttle(MUTATION_THROTTLE)
  updateGlobal(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Body(new ZodBodyPipe(UpdateCharacterSchema)) body: UpdateCharacterInputDto,
  ): Promise<CharacterDetailsView> {
    return this.charactersService.updateGlobal({ characterId, input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "The confirm flag is missing or not true" })
  @ApiConflictResponse({
    description:
      "character_impact_changed: the reader-safe deletion impact no longer matches expectedImpact, or expectedImpact is missing while the delete removes counted items, details.preview carries the fresh preview",
  })
  @ApiNotFoundResponse({ description: "Character not found" })
  @ApiOkResponse({
    description: "The character was soft-deleted and scheduled for purge",
    type: CharacterDeletionResultDto,
  })
  @ApiOperation({ summary: "Soft-delete a character with an undo window" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @ApiQuery({ description: "Must be true to confirm the delete", name: "confirm", required: true })
  @ApiQuery({
    description:
      "The expectedImpact fingerprint from the deletion preview, required whenever the preview counts anything the delete removes",
    name: "expectedImpact",
    required: false,
  })
  @Delete(":characterId")
  @Throttle(MUTATION_THROTTLE)
  softDelete(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Query(new ZodQueryPipe(DeleteCharacterQuerySchema)) query: DeleteCharacterQueryDto,
  ): Promise<CharacterDeletionResult> {
    return this.lifecycleService.softDelete({
      characterId,
      expectedImpact: query.expectedImpact,
      userId: user.id,
    });
  }

  @ApiNotFoundResponse({ description: "Character not found or already purged" })
  @ApiOkResponse({ description: "The restored character", type: CharacterDetailsViewDto })
  @ApiOperation({ summary: "Restore a soft-deleted character within the undo window" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @ApiTrashRestore()
  @HttpCode(HTTP_STATUS.OK)
  @Post(":characterId/restore")
  @Throttle(MUTATION_THROTTLE)
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Query(new ZodQueryPipe(RestoreTrashItemQuerySchema)) query: RestoreTrashItemQueryDto,
  ): Promise<CharacterDetailsView> {
    return this.lifecycleService.restore({
      characterId,
      expectedDeletedAt: query.expectedDeletedAt,
      userId: user.id,
    });
  }
}
