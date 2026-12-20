import type {
  BookDeletePreview,
  BulkActionResult,
  BulkBookDeleteResult,
  BulkPagesCountResult,
} from "@app/shared";

import {
  BulkBookIdsSchema,
  BulkFavoriteInputSchema,
  BulkListsInputSchema,
  BulkOwnershipStatusInputSchema,
  BulkPagesCountInputSchema,
  BulkReadingStatusInputSchema,
  BulkTagsInputSchema,
} from "@app/shared";
import { Body, Controller, HttpCode, Patch, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { seconds, Throttle } from "@nestjs/throttler";

import type { AuthenticatedUser } from "../../auth/index.js";

import { HTTP_STATUS } from "../../../core/http-status.js";
import { ZodBodyPipe } from "../../../core/pipes/zod-body.pipe.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { BookDeletionService } from "../application/book-deletion.service.js";
import { BulkBooksService } from "../application/bulk-books.service.js";
import { BulkBookIdsDto } from "./input-dto/bulk-book-ids.input-dto.js";
import { BulkFavoriteInputDto } from "./input-dto/bulk-favorite.input-dto.js";
import { BulkListsInputDto } from "./input-dto/bulk-lists.input-dto.js";
import { BulkOwnershipStatusInputDto } from "./input-dto/bulk-ownership-status.input-dto.js";
import { BulkPagesCountInputDto } from "./input-dto/bulk-pages-count.input-dto.js";
import { BulkReadingStatusInputDto } from "./input-dto/bulk-reading-status.input-dto.js";
import { BulkTagsInputDto } from "./input-dto/bulk-tags.input-dto.js";
import { BookDeletePreviewDto } from "./view-dto/book-delete-preview.view-dto.js";
import { BulkActionResultDto } from "./view-dto/bulk-action-result.view-dto.js";
import { BulkBookDeleteResultDto } from "./view-dto/bulk-book-delete-result.view-dto.js";
import { BulkPagesCountResultDto } from "./view-dto/bulk-pages-count-result.view-dto.js";

const BULK_ACTION_TTL_SECONDS = 60;
const BULK_ACTION_LIMIT = 30;
@ApiTags("books")
@Controller("api/books/bulk")
@JwtProtected()
@Throttle({ default: { limit: BULK_ACTION_LIMIT, ttl: seconds(BULK_ACTION_TTL_SECONDS) } })
export class BulkBooksController {
  constructor(
    private readonly bulkBooksService: BulkBooksService,
    private readonly bookDeletionService: BookDeletionService,
  ) {}

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkFavoriteInputDto })
  @ApiOkResponse({ description: "Number of affected books", type: BulkActionResultDto })
  @ApiOperation({ summary: "Set the favorite flag on the selected books" })
  @Patch("favorite")
  favorite(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkFavoriteInputSchema)) body: BulkFavoriteInputDto,
  ): Promise<BulkActionResult> {
    return this.bulkBooksService.setFavorite({ input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkReadingStatusInputDto })
  @ApiOkResponse({ description: "Number of affected books", type: BulkActionResultDto })
  @ApiOperation({ summary: "Change the reading status of the selected books" })
  @Patch("reading-status")
  readingStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkReadingStatusInputSchema)) body: BulkReadingStatusInputDto,
  ): Promise<BulkActionResult> {
    return this.bulkBooksService.setReadingStatus({ input: body, userId: user.id });
  }

  @ApiBadRequestResponse({
    description: "Validation failed, or the target is not want_to_buy, owned or none",
  })
  @ApiBody({ type: BulkOwnershipStatusInputDto })
  @ApiOkResponse({
    description:
      "Number of books changed; books with an active loan or order, a disallowed source status or purchase data the change would delete are skipped",
    type: BulkActionResultDto,
  })
  @ApiOperation({ summary: "Change the ownership status of the selected books" })
  @Patch("ownership-status")
  ownershipStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkOwnershipStatusInputSchema)) body: BulkOwnershipStatusInputDto,
  ): Promise<BulkActionResult> {
    return this.bulkBooksService.setOwnershipStatus({ input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkPagesCountInputDto })
  @ApiOkResponse({
    description: "Per-book result of the page-count update",
    type: BulkPagesCountResultDto,
  })
  @ApiOperation({ summary: "Update page counts for the selected books with partial success" })
  @Patch("pages-count")
  pagesCount(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkPagesCountInputSchema)) body: BulkPagesCountInputDto,
  ): Promise<BulkPagesCountResult> {
    return this.bulkBooksService.updatePagesCount({ input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkTagsInputDto })
  @ApiOkResponse({ description: "Number of affected books", type: BulkActionResultDto })
  @ApiOperation({ summary: "Add tags to the selected books" })
  @HttpCode(HTTP_STATUS.OK)
  @Post("tags")
  tags(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkTagsInputSchema)) body: BulkTagsInputDto,
  ): Promise<BulkActionResult> {
    return this.bulkBooksService.addTags({ input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkListsInputDto })
  @ApiNotFoundResponse({ description: "List not found" })
  @ApiOkResponse({ description: "Number of affected books", type: BulkActionResultDto })
  @ApiOperation({ summary: "Add the selected books to custom lists" })
  @HttpCode(HTTP_STATUS.OK)
  @Post("lists")
  lists(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkListsInputSchema)) body: BulkListsInputDto,
  ): Promise<BulkActionResult> {
    return this.bulkBooksService.addToLists({ input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkBookIdsDto })
  @ApiOkResponse({ description: "Number of newly queued books", type: BulkActionResultDto })
  @ApiOperation({ summary: "Add the selected books to the reading queue" })
  @HttpCode(HTTP_STATUS.OK)
  @Post("reading-queue")
  readingQueue(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkBookIdsSchema)) body: BulkBookIdsDto,
  ): Promise<BulkActionResult> {
    return this.bulkBooksService.addToReadingQueue({ input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkBookIdsDto })
  @ApiOkResponse({
    description:
      "Delete eligibility per requested book, in request order with duplicates removed; missing, foreign and trashed books are unavailable, books with an active loan or delivery are blocked with reasons",
    type: BookDeletePreviewDto,
  })
  @ApiOperation({ summary: "Preview which of the selected books can be moved to the trash" })
  @HttpCode(HTTP_STATUS.OK)
  @Post("delete-preview")
  deletePreview(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkBookIdsSchema)) body: BulkBookIdsDto,
  ): Promise<BookDeletePreview> {
    return this.bookDeletionService.preview({ bookIds: body.bookIds, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: BulkBookIdsDto })
  @ApiOkResponse({
    description:
      "affected counts the books actually moved to the trash; items reports each requested book as deleted (with deletedAt and purgeAt), blocked (active loan or delivery), already_trashed or unavailable",
    type: BulkBookDeleteResultDto,
  })
  @ApiOperation({ summary: "Move the selected books to the trash" })
  @HttpCode(HTTP_STATUS.OK)
  @Post("delete")
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(BulkBookIdsSchema)) body: BulkBookIdsDto,
  ): Promise<BulkBookDeleteResult> {
    return this.bookDeletionService.deleteBooks({ bookIds: body.bookIds, userId: user.id });
  }
}
