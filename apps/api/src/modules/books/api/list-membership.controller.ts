import type {
  AddBooksToListResult,
  MoveListBookInput,
  RemoveBooksFromListResult,
  ReturnBooksToListResult,
} from "@app/shared";

import {
  AddBooksToListInputSchema,
  MoveListBookInputSchema,
  RemoveBooksFromListInputSchema,
  ReturnBooksToListInputSchema,
} from "@app/shared";
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBody,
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
import { MUTATION_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { ListMembershipService } from "../application/list-membership.service.js";
import { AddBooksToListInputDto } from "./input-dto/add-books-to-list.input-dto.js";
import { MoveListBookInputDto } from "./input-dto/move-list-book.input-dto.js";
import { RemoveBooksFromListInputDto } from "./input-dto/remove-books-from-list.input-dto.js";
import { ReturnBooksToListInputDto } from "./input-dto/return-books-to-list.input-dto.js";
import { AddBooksToListResultDto } from "./view-dto/add-books-to-list-result.view-dto.js";
import { RemoveBooksFromListResultDto } from "./view-dto/remove-books-from-list-result.view-dto.js";
import { ReturnBooksToListResultDto } from "./view-dto/return-books-to-list-result.view-dto.js";

@ApiTags("lists")
@Controller("api/lists")
@JwtProtected()
export class ListMembershipController {
  constructor(private readonly listMembershipService: ListMembershipService) {}

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: AddBooksToListInputDto })
  @ApiNotFoundResponse({ description: "List not found" })
  @ApiOkResponse({
    description: "How many memberships were created and the new total count",
    type: AddBooksToListResultDto,
  })
  @ApiOperation({ summary: "Add owned books to a custom list" })
  @ApiParam({ name: "listId", required: true })
  @HttpCode(HTTP_STATUS.OK)
  @Post(":listId/books")
  addBooks(
    @CurrentUser() user: AuthenticatedUser,
    @Param("listId", ParseUUIDPipe) listId: string,
    @Body(new ZodBodyPipe(AddBooksToListInputSchema)) body: AddBooksToListInputDto,
  ): Promise<AddBooksToListResult> {
    return this.listMembershipService.addBooks({ input: body, listId, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: RemoveBooksFromListInputDto })
  @ApiNotFoundResponse({ description: "List not found" })
  @ApiOkResponse({
    description:
      "The removed memberships with their former positions and return tokens, the requested books left unchanged, and the new total count",
    type: RemoveBooksFromListResultDto,
  })
  @ApiOperation({ summary: "Remove several books from a custom list and re-sequence positions" })
  @ApiParam({ name: "listId", required: true })
  @HttpCode(HTTP_STATUS.OK)
  @Post(":listId/books/remove")
  removeBooks(
    @CurrentUser() user: AuthenticatedUser,
    @Param("listId", ParseUUIDPipe) listId: string,
    @Body(new ZodBodyPipe(RemoveBooksFromListInputSchema)) body: RemoveBooksFromListInputDto,
  ): Promise<RemoveBooksFromListResult> {
    return this.listMembershipService.removeBooks({ input: body, listId, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: ReturnBooksToListInputDto })
  @ApiNotFoundResponse({ description: "List not found" })
  @ApiOkResponse({
    description:
      "Per book outcome: returned at its server-derived position, already present, or rejected with a reason",
    type: ReturnBooksToListResultDto,
  })
  @ApiOperation({
    summary: "Return books removed from a custom list to their former positions",
  })
  @ApiParam({ name: "listId", required: true })
  @HttpCode(HTTP_STATUS.OK)
  @Post(":listId/books/return")
  @Throttle(MUTATION_THROTTLE)
  returnBooks(
    @CurrentUser() user: AuthenticatedUser,
    @Param("listId", ParseUUIDPipe) listId: string,
    @Body(new ZodBodyPipe(ReturnBooksToListInputSchema)) body: ReturnBooksToListInputDto,
  ): Promise<ReturnBooksToListResult> {
    return this.listMembershipService.returnBooks({ input: body, listId, userId: user.id });
  }

  @ApiNoContentResponse({ description: "The book was removed from the list" })
  @ApiNotFoundResponse({ description: "List not found or the book is not in the list" })
  @ApiOperation({ summary: "Remove a book from a custom list and re-sequence positions" })
  @ApiParam({ name: "listId", required: true })
  @ApiParam({ name: "bookId", required: true })
  @Delete(":listId/books/:bookId")
  @HttpCode(HTTP_STATUS.NO_CONTENT)
  removeBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param("listId", ParseUUIDPipe) listId: string,
    @Param("bookId", ParseUUIDPipe) bookId: string,
  ): Promise<void> {
    return this.listMembershipService.removeBook({ bookId, listId, userId: user.id });
  }

  @ApiBadRequestResponse({
    description:
      "Validation failed, the book is already at the top or bottom, or the list holds too many books to reorder",
  })
  @ApiBody({ type: MoveListBookInputDto })
  @ApiNoContentResponse({ description: "The book was moved" })
  @ApiNotFoundResponse({ description: "List not found or the book is not in the list" })
  @ApiOperation({
    summary: "Move a book one step or to an explicit position within a custom list",
  })
  @ApiParam({ name: "listId", required: true })
  @ApiParam({ name: "bookId", required: true })
  @HttpCode(HTTP_STATUS.NO_CONTENT)
  @Patch(":listId/books/:bookId/position")
  moveBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param("listId", ParseUUIDPipe) listId: string,
    @Param("bookId", ParseUUIDPipe) bookId: string,
    @Body(new ZodBodyPipe(MoveListBookInputSchema)) body: MoveListBookInput,
  ): Promise<void> {
    return this.listMembershipService.moveBook({
      bookId,
      input: body,
      listId,
      userId: user.id,
    });
  }
}
