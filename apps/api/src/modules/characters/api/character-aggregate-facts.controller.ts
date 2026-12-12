import type { CharacterAggregateFactView, Paginator } from "@app/shared";

import { CharacterAggregateFactsQuerySchema } from "@app/shared";
import { Controller, Get, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import type { AuthenticatedUser } from "../../auth/index.js";

import { ZodQueryPipe } from "../../../core/pipes/zod-query.pipe.js";
import { READ_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { CharacterAggregateFactsService } from "../application/character-aggregate-facts.service.js";
import { CharacterAggregateFactsQueryDto } from "./input-dto/character-aggregate-facts-query.input-dto.js";
import { PaginatedCharacterAggregateFactsDto } from "./view-dto/paginated-character-aggregate-facts.view-dto.js";

@ApiTags("characters")
@Controller("api/characters/:characterId/facts")
@JwtProtected()
export class CharacterAggregateFactsController {
  constructor(private readonly characterAggregateFactsService: CharacterAggregateFactsService) {}

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiNotFoundResponse({
    description: "Character not found, or the book filter names a book it does not appear in",
  })
  @ApiOkResponse({
    description:
      "The character's facts across the books the reader may see, newest first: a finished or reread book in full, a reading, paused or dnf book only for facts with a page up to the current page",
    type: PaginatedCharacterAggregateFactsDto,
  })
  @ApiOperation({ summary: "List and search a character's reader-safe facts across books" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @ApiQuery({ name: "bookId", required: false })
  @ApiQuery({ name: "q", required: false })
  @ApiQuery({ name: "pageNumber", required: false })
  @ApiQuery({ name: "pageSize", required: false })
  @Get()
  @Throttle(READ_THROTTLE)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
    @Query(new ZodQueryPipe(CharacterAggregateFactsQuerySchema))
    query: CharacterAggregateFactsQueryDto,
  ): Promise<Paginator<CharacterAggregateFactView>> {
    return this.characterAggregateFactsService.list({ characterId, query, userId: user.id });
  }
}
