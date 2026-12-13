import type { CharacterExploreSummaryView } from "@app/shared";

import { Controller, Get, Param, ParseUUIDPipe } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import type { AuthenticatedUser } from "../../auth/index.js";

import { READ_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { CharacterExploreSummaryService } from "../application/character-explore-summary.service.js";
import { CharacterExploreSummaryViewDto } from "./view-dto/character-explore-summary.view-dto.js";

@ApiTags("characters")
@Controller("api/characters/:characterId/explore-summary")
@JwtProtected()
export class CharacterExploreSummaryController {
  constructor(private readonly characterExploreSummaryService: CharacterExploreSummaryService) {}

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiNotFoundResponse({ description: "Character not found" })
  @ApiOkResponse({
    description:
      "Per book the character appears in: fact, note and relationship counts and whether its graphs have anything to show at the saved reading progress",
    type: CharacterExploreSummaryViewDto,
  })
  @ApiOperation({ summary: "Summarize what can be explored about a character in each book" })
  @ApiParam({ description: "Character id", name: "characterId" })
  @Get()
  @Throttle(READ_THROTTLE)
  getSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param("characterId", ParseUUIDPipe) characterId: string,
  ): Promise<CharacterExploreSummaryView> {
    return this.characterExploreSummaryService.getSummary({ characterId, userId: user.id });
  }
}
