import type {
  AddedBookStoreLinkView,
  BookStoreLinksView,
  BookStoreLinkView,
  DeletedBookStoreLinkView,
} from "@app/shared";

import { CreateBookStoreLinkRequestSchema, UpdateBookStoreLinkInputSchema } from "@app/shared";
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
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import type { AuthenticatedUser } from "../../auth/index.js";

import { HTTP_STATUS } from "../../../core/http-status.js";
import { ZodBodyPipe } from "../../../core/pipes/zod-body.pipe.js";
import { MUTATION_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { BookStoreLinkService } from "../application/book-store-link.service.js";
import { CreateBookStoreLinkInputDto } from "./input-dto/create-book-store-link.input-dto.js";
import { UpdateBookStoreLinkInputDto } from "./input-dto/update-book-store-link.input-dto.js";
import {
  AddedBookStoreLinkViewDto,
  BookStoreLinksViewDto,
  BookStoreLinkViewDto,
  DeletedBookStoreLinkViewDto,
} from "./view-dto/book-store-link.view-dto.js";

@ApiTags("books")
@Controller("api/books")
export class BookStoreLinkController {
  constructor(private readonly bookStoreLinkService: BookStoreLinkService) {}
  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOkResponse({
    description: "The store links of the book with the derived best offer",
    type: BookStoreLinksViewDto,
  })
  @ApiOperation({ summary: "List the store links of a book with its best offer" })
  @Get(":id/store-links")
  @JwtProtected()
  getBookStoreLinks(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<BookStoreLinksView> {
    return this.bookStoreLinkService.getBookStoreLinks({ bookId: id, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: CreateBookStoreLinkInputDto })
  @ApiConflictResponse({
    description:
      "Duplicate store link URL, link limit reached, or expectedGeneration no longer matches the book's store links",
  })
  @ApiCreatedResponse({
    description:
      "The created store link (outcome created), or for a guarded return the equivalent link that already exists (outcome already_present)",
    type: AddedBookStoreLinkViewDto,
  })
  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOperation({ summary: "Add a store link to a book" })
  @HttpCode(HTTP_STATUS.CREATED)
  @JwtProtected()
  @Post(":id/store-links")
  @Throttle(MUTATION_THROTTLE)
  addLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodBodyPipe(CreateBookStoreLinkRequestSchema)) body: CreateBookStoreLinkInputDto,
  ): Promise<AddedBookStoreLinkView> {
    return this.bookStoreLinkService.addLink({ bookId: id, input: body, userId: user.id });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: UpdateBookStoreLinkInputDto })
  @ApiConflictResponse({ description: "Duplicate store link URL" })
  @ApiNotFoundResponse({ description: "Book or store link not found" })
  @ApiOkResponse({ description: "The updated store link", type: BookStoreLinkViewDto })
  @ApiOperation({ summary: "Edit a store link of a book" })
  @HttpCode(HTTP_STATUS.OK)
  @JwtProtected()
  @Patch(":id/store-links/:linkId")
  @Throttle(MUTATION_THROTTLE)
  editLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("linkId", ParseUUIDPipe) linkId: string,
    @Body(new ZodBodyPipe(UpdateBookStoreLinkInputSchema)) body: UpdateBookStoreLinkInputDto,
  ): Promise<BookStoreLinkView> {
    return this.bookStoreLinkService.editLink({
      bookId: id,
      input: body,
      linkId,
      userId: user.id,
    });
  }
  @ApiNotFoundResponse({ description: "Book or store link not found" })
  @ApiOkResponse({
    description:
      "The removed link fields a return can send back, with the store links generation to pass as expectedGeneration",
    type: DeletedBookStoreLinkViewDto,
  })
  @ApiOperation({ summary: "Remove a store link from a book" })
  @Delete(":id/store-links/:linkId")
  @HttpCode(HTTP_STATUS.OK)
  @JwtProtected()
  @Throttle(MUTATION_THROTTLE)
  deleteLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("linkId", ParseUUIDPipe) linkId: string,
  ): Promise<DeletedBookStoreLinkView> {
    return this.bookStoreLinkService.deleteLink({ bookId: id, linkId, userId: user.id });
  }
}
