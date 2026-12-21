import type { QuoteCreateIntentStatus, QuoteDeletionResult, QuoteView } from "@app/shared";

import {
  CreateQuoteInputSchema,
  RestoreTrashItemQuerySchema,
  UpdateQuoteInputSchema,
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
import { QuoteCreateIntentService } from "../application/quote-create-intent.service.js";
import { QuoteLifecycleService } from "../application/quote-lifecycle.service.js";
import { QuotesService } from "../application/quotes.service.js";
import { CreateQuoteInputDto } from "./input-dto/create-quote.input-dto.js";
import { UpdateQuoteInputDto } from "./input-dto/update-quote.input-dto.js";
import { QuoteCreateIntentStatusDto } from "./view-dto/quote-create-intent-status.view-dto.js";
import { QuoteDeletionResultDto } from "./view-dto/quote-deletion-result.view-dto.js";
import { QuoteViewDto } from "./view-dto/quote.view-dto.js";

@ApiTags("quotes")
@Controller("api/books")
@JwtProtected()
export class BookQuotesController {
  constructor(
    private readonly quotesService: QuotesService,
    private readonly lifecycleService: QuoteLifecycleService,
    private readonly createIntentService: QuoteCreateIntentService,
  ) {}

  @ApiOkResponse({
    description:
      "What is known about the submission. An unknown intent is not proof that the quote was not created.",
    type: QuoteCreateIntentStatusDto,
  })
  @ApiOperation({ summary: "Check whether a quote submission was committed" })
  @Get(":bookId/quotes/create-intents/:intentId")
  @Throttle(READ_THROTTLE)
  getQuoteCreateIntent(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("intentId", ParseUUIDPipe) intentId: string,
  ): Promise<QuoteCreateIntentStatus> {
    return this.createIntentService.status({ bookId, intentId, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: CreateQuoteInputDto })
  @ApiConflictResponse({
    description:
      "The create intent is expired, was used for a different quote, or its quote is no longer available",
  })
  @ApiCreatedResponse({ description: "The created quote", type: QuoteViewDto })
  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOperation({ summary: "Add a quote to a book" })
  @HttpCode(HTTP_STATUS.CREATED)
  @Post(":bookId/quotes")
  @Throttle(MUTATION_THROTTLE)
  createQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Body(new ZodBodyPipe(CreateQuoteInputSchema)) body: CreateQuoteInputDto,
  ): Promise<QuoteView> {
    return this.quotesService.createForBook({ bookId, input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: UpdateQuoteInputDto })
  @ApiNotFoundResponse({ description: "Book or quote not found" })
  @ApiOkResponse({ description: "The updated quote", type: QuoteViewDto })
  @ApiOperation({ summary: "Edit a book quote, including its spoiler and favorite flags" })
  @HttpCode(HTTP_STATUS.OK)
  @Patch(":bookId/quotes/:quoteId")
  @Throttle(MUTATION_THROTTLE)
  updateQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("quoteId", ParseUUIDPipe) quoteId: string,
    @Body(new ZodBodyPipe(UpdateQuoteInputSchema)) body: UpdateQuoteInputDto,
  ): Promise<QuoteView> {
    return this.quotesService.updateForBook({ bookId, input: body, quoteId, userId: user.id });
  }

  @ApiNotFoundResponse({ description: "Book or quote not found" })
  @ApiOkResponse({
    description: "The quote was moved to the trash and scheduled for purge",
    type: QuoteDeletionResultDto,
  })
  @ApiOperation({ summary: "Move a book quote to the trash" })
  @Delete(":bookId/quotes/:quoteId")
  @Throttle(MUTATION_THROTTLE)
  deleteQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("quoteId", ParseUUIDPipe) quoteId: string,
  ): Promise<QuoteDeletionResult> {
    return this.quotesService.deleteForBook({ bookId, quoteId, userId: user.id });
  }

  @ApiNoContentResponse({ description: "The quote was restored" })
  @ApiNotFoundResponse({ description: "Quote not found in the trash" })
  @ApiOperation({ summary: "Restore a book quote from the trash" })
  @ApiTrashRestore()
  @HttpCode(HTTP_STATUS.NO_CONTENT)
  @Post(":bookId/quotes/:quoteId/restore")
  @Throttle(MUTATION_THROTTLE)
  restoreQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Param("quoteId", ParseUUIDPipe) quoteId: string,
    @Query(new ZodQueryPipe(RestoreTrashItemQuerySchema)) query: RestoreTrashItemQueryDto,
  ): Promise<void> {
    return this.lifecycleService.restore({
      bookId,
      expectedDeletedAt: query.expectedDeletedAt,
      quoteId,
      userId: user.id,
    });
  }
}
