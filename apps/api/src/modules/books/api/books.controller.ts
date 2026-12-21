import type {
  BookDeletionResult,
  BookDetailsView,
  BookFacetsView,
  BookView,
  DedicationsQuickCounts,
  DedicationsSummaryView,
  FavoritesSummaryView,
  LibraryOverviewView,
  LibraryQuickCounts,
  PaginatedTrashedBooks,
  Paginator,
  RecentPurchaseStores,
  WishlistFacetsView,
  WishlistQuery,
  WishlistView,
} from "@app/shared";

import {
  BookFacetsQuerySchema,
  CreateBookInputSchema,
  DedicationsQuerySchema,
  DedicationsQuickCountsQuerySchema,
  LibraryBooksQuerySchema,
  LibraryOverviewQuerySchema,
  LibraryQuickCountsQuerySchema,
  OwnershipStatusSchema,
  RecentPurchaseStoresQuerySchema,
  RestoreTrashItemQuerySchema,
  TrashedBooksQuerySchema,
  UpdateBookInputSchema,
  WishlistQuerySchema,
} from "@app/shared";
import {
  Body,
  Controller,
  Delete,
  Get,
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
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { seconds, Throttle } from "@nestjs/throttler";

import type { AuthenticatedUser } from "../../auth/index.js";

import { ZodBodyPipe } from "../../../core/pipes/zod-body.pipe.js";
import { ZodQueryPipe } from "../../../core/pipes/zod-query.pipe.js";
import { MUTATION_THROTTLE, READ_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { ApiTrashRestore, RestoreTrashItemQueryDto } from "../../trash/index.js";
import { BookFacetsService } from "../application/book-facets.service.js";
import { BookLibraryReadService } from "../application/book-library-read.service.js";
import { BookLifecycleService } from "../application/book-lifecycle.service.js";
import { BooksService } from "../application/books.service.js";
import { DedicationsService } from "../application/dedications.service.js";
import { WishlistService } from "../application/wishlist.service.js";
import { BookFacetsQueryDto } from "./input-dto/book-facets.input-dto.js";
import { CreateBookInputDto } from "./input-dto/create-book.input-dto.js";
import { DedicationsQueryDto } from "./input-dto/dedications-query.input-dto.js";
import { DedicationsQuickCountsQueryDto } from "./input-dto/dedications-quick-counts-query.input-dto.js";
import { LibraryBooksQueryDto } from "./input-dto/library-books-query.input-dto.js";
import { LibraryOverviewQueryDto } from "./input-dto/library-overview-query.input-dto.js";
import { LibraryQuickCountsQueryDto } from "./input-dto/library-quick-counts-query.input-dto.js";
import { RecentPurchaseStoresQueryDto } from "./input-dto/recent-purchase-stores-query.input-dto.js";
import { TrashedBooksQueryDto } from "./input-dto/trashed-books-query.input-dto.js";
import { UpdateBookInputDto } from "./input-dto/update-book.input-dto.js";
import { WishlistQueryDto } from "./input-dto/wishlist-query.input-dto.js";
import { BookDeletionResultDto } from "./view-dto/book-deletion-result.view-dto.js";
import { BookDetailsViewDto } from "./view-dto/book-details.view-dto.js";
import { BookFacetsViewDto } from "./view-dto/book-facets.view-dto.js";
import { BookViewDto } from "./view-dto/book.view-dto.js";
import { DedicationsQuickCountsViewDto } from "./view-dto/dedications-quick-counts.view-dto.js";
import { DedicationsSummaryViewDto } from "./view-dto/dedications.view-dto.js";
import { FavoritesSummaryViewDto } from "./view-dto/favorites-summary.view-dto.js";
import { LibraryOverviewViewDto } from "./view-dto/library-overview.view-dto.js";
import { LibraryQuickCountsViewDto } from "./view-dto/library-quick-counts.view-dto.js";
import { PaginatedBooksDto } from "./view-dto/paginated-books.view-dto.js";
import { PaginatedTrashedBooksDto } from "./view-dto/paginated-trashed-books.view-dto.js";
import { WishlistFacetsViewDto } from "./view-dto/wishlist-facets.view-dto.js";
import { WishlistViewDto } from "./view-dto/wishlist.view-dto.js";

const CREATE_BOOK_TTL_SECONDS = 60;
const CREATE_BOOK_LIMIT = 30;
@ApiTags("books")
@Controller("api/books")
export class BooksController {
  constructor(
    private readonly booksService: BooksService,
    private readonly lifecycleService: BookLifecycleService,
    private readonly libraryReadService: BookLibraryReadService,
    private readonly wishlistService: WishlistService,
    private readonly dedicationsService: DedicationsService,
    private readonly bookFacetsService: BookFacetsService,
  ) {}

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: CreateBookInputDto })
  @ApiCreatedResponse({ description: "The created book", type: BookViewDto })
  @ApiNotFoundResponse({ description: "Author or publisher not found" })
  @ApiOperation({ summary: "Create a book in the current user library" })
  @JwtProtected()
  @Post()
  @Throttle({ default: { limit: CREATE_BOOK_LIMIT, ttl: seconds(CREATE_BOOK_TTL_SECONDS) } })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(CreateBookInputSchema)) body: CreateBookInputDto,
  ): Promise<BookView> {
    return this.booksService.create(user.id, body);
  }
  @ApiOkResponse({ description: "A page of the current user books", type: PaginatedBooksDto })
  @ApiOperation({ summary: "List and filter the current user library" })
  @Get()
  @JwtProtected()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(LibraryBooksQuerySchema)) query: LibraryBooksQueryDto,
  ): Promise<Paginator<BookView>> {
    return this.libraryReadService.list({ query, userId: user.id });
  }
  @ApiOkResponse({
    description: "Library overview for the current user",
    type: LibraryOverviewViewDto,
  })
  @ApiOperation({ summary: "Get the current user library overview" })
  @ApiQuery({
    description: "Scope the overview to these ownership statuses (physical library)",
    enum: OwnershipStatusSchema.options,
    isArray: true,
    name: "owner",
    required: false,
  })
  @ApiQuery({
    description: "Scope every summary count to the current user books of this publisher",
    format: "uuid",
    name: "publisher",
    required: false,
    type: String,
  })
  @Get("overview")
  @JwtProtected()
  overview(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(LibraryOverviewQuerySchema)) query: LibraryOverviewQueryDto,
  ): Promise<LibraryOverviewView> {
    return this.libraryReadService.overview({ query, userId: user.id });
  }
  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiOkResponse({
    description:
      "How many books each library quick filter would show under the given search and advanced filters, ignoring the selected quick filter",
    type: LibraryQuickCountsViewDto,
  })
  @ApiOperation({ summary: "Count the current user library books per quick filter" })
  @Get("quick-counts")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  quickCounts(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(LibraryQuickCountsQuerySchema)) query: LibraryQuickCountsQueryDto,
  ): Promise<LibraryQuickCounts> {
    return this.libraryReadService.quickCounts({ query, userId: user.id });
  }
  @ApiOkResponse({
    description: "Store names the current user recently used in purchase details",
    type: [String],
  })
  @ApiOperation({ summary: "List recently used purchase stores for the current user" })
  @ApiQuery({ name: "limit", required: false })
  @Get("purchase-stores")
  @JwtProtected()
  purchaseStores(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(RecentPurchaseStoresQuerySchema)) query: RecentPurchaseStoresQueryDto,
  ): Promise<RecentPurchaseStores> {
    return this.libraryReadService.recentPurchaseStores({ limit: query.limit, userId: user.id });
  }
  @ApiOkResponse({
    description: "Favorites summary for the current user",
    type: FavoritesSummaryViewDto,
  })
  @ApiOperation({ summary: "Get the current user favorites summary" })
  @Get("favorites-summary")
  @JwtProtected()
  favoritesSummary(@CurrentUser() user: AuthenticatedUser): Promise<FavoritesSummaryView> {
    return this.libraryReadService.favoritesSummary(user.id);
  }
  @ApiOkResponse({
    description: "The current user books-to-buy wishlist with a per-currency summary",
    type: WishlistViewDto,
  })
  @ApiOperation({ summary: "Get the current user books-to-buy wishlist" })
  @Get("wishlist")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  wishlist(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(WishlistQuerySchema)) query: WishlistQueryDto,
  ): Promise<WishlistView> {
    return this.wishlistService.getWishlist({ query: query as WishlistQuery, userId: user.id });
  }
  @ApiOkResponse({
    description: "Authors and genres present in the requested book scope, with book counts",
    type: BookFacetsViewDto,
  })
  @ApiOperation({
    summary: "Get the author and genre filter facets of a book scope, authors optionally searched",
  })
  @Get("facets")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  facets(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(BookFacetsQuerySchema)) query: BookFacetsQueryDto,
  ): Promise<BookFacetsView> {
    return this.bookFacetsService.facets({
      publisherId: query.publisher,
      scope: query.scope,
      search: query.q,
      userId: user.id,
    });
  }
  @ApiOkResponse({
    description: "Store names available across the whole wishlist, ignoring the active filters",
    type: WishlistFacetsViewDto,
  })
  @ApiOperation({ summary: "Get the filter facets of the current user books-to-buy wishlist" })
  @Get("wishlist/facets")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  wishlistFacets(@CurrentUser() user: AuthenticatedUser): Promise<WishlistFacetsView> {
    return this.wishlistService.getFacets({ userId: user.id });
  }
  @ApiOkResponse({
    description: "A page of the current user books that carry a dedication",
    type: PaginatedBooksDto,
  })
  @ApiOperation({ summary: "List and filter the current user books that carry a dedication" })
  @Get("dedications")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  dedications(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(DedicationsQuerySchema)) query: DedicationsQueryDto,
  ): Promise<Paginator<BookView>> {
    return this.dedicationsService.getDedications({ query, userId: user.id });
  }
  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiOkResponse({
    description:
      "How many dedications each quick filter would show under the given search and genre, ignoring the selected quick filter",
    type: DedicationsQuickCountsViewDto,
  })
  @ApiOperation({ summary: "Count the current user dedications per quick filter" })
  @Get("dedications/quick-counts")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  dedicationsQuickCounts(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(DedicationsQuickCountsQuerySchema))
    query: DedicationsQuickCountsQueryDto,
  ): Promise<DedicationsQuickCounts> {
    return this.dedicationsService.getDedicationsQuickCounts({ query, userId: user.id });
  }
  @ApiOkResponse({
    description: "Dedications summary for the current user",
    type: DedicationsSummaryViewDto,
  })
  @ApiOperation({ summary: "Get the current user dedications summary" })
  @Get("dedications/summary")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  dedicationsSummary(@CurrentUser() user: AuthenticatedUser): Promise<DedicationsSummaryView> {
    return this.dedicationsService.getDedicationsSummary({ userId: user.id });
  }
  @ApiOkResponse({
    description: "A page of the current user trashed books",
    type: PaginatedTrashedBooksDto,
  })
  @ApiOperation({ summary: "List books waiting in the trash before their scheduled purge" })
  @Get("trash")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  listTrash(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(TrashedBooksQuerySchema)) query: TrashedBooksQueryDto,
  ): Promise<PaginatedTrashedBooks> {
    return this.lifecycleService.listTrash({ query, userId: user.id });
  }

  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOkResponse({ description: "The requested book", type: BookDetailsViewDto })
  @ApiOperation({ summary: "Get a book by id" })
  @Get(":id")
  @JwtProtected()
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<BookDetailsView> {
    return this.booksService.getById(user.id, id);
  }

  @ApiBadRequestResponse({
    description:
      "Validation failed; code book_edit_guard_required: expectedEdit misses a block the request changes",
  })
  @ApiBody({ type: UpdateBookInputDto })
  @ApiConflictResponse({
    description:
      "code book_edit_conflict: a changed block differs from expectedEdit, details.conflictKeys lists the blocks. Other conflicts: a reading status change would clear a rating or impression missing from confirmedLosses, or a finished or abandoned book is added to the reading queue",
  })
  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOkResponse({ description: "The updated book", type: BookViewDto })
  @ApiOperation({ summary: "Update a book in the current user library" })
  @JwtProtected()
  @Patch(":id")
  @Throttle(MUTATION_THROTTLE)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodBodyPipe(UpdateBookInputSchema)) body: UpdateBookInputDto,
  ): Promise<BookView> {
    return this.booksService.update(user.id, id, body);
  }
  @ApiConflictResponse({
    description:
      "code book_delete_blocked: the book has an active loan or an active delivery; details.reasons lists active_loan and/or active_delivery",
  })
  @ApiNotFoundResponse({ description: "Book not found" })
  @ApiOkResponse({
    description: "The book was moved to the trash and scheduled for purge",
    type: BookDeletionResultDto,
  })
  @ApiOperation({ summary: "Move a book to the trash" })
  @Delete(":id")
  @JwtProtected()
  @Throttle(MUTATION_THROTTLE)
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<BookDeletionResult> {
    return this.lifecycleService.softDelete({ bookId: id, userId: user.id });
  }

  @ApiNotFoundResponse({ description: "Book not found in the trash" })
  @ApiOkResponse({ description: "The restored book", type: BookViewDto })
  @ApiOperation({ summary: "Restore a book from the trash" })
  @ApiTrashRestore()
  @JwtProtected()
  @Post(":id/restore")
  @Throttle(MUTATION_THROTTLE)
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Query(new ZodQueryPipe(RestoreTrashItemQuerySchema)) query: RestoreTrashItemQueryDto,
  ): Promise<BookView> {
    return this.lifecycleService.restore({
      bookId: id,
      expectedDeletedAt: query.expectedDeletedAt,
      userId: user.id,
    });
  }
}
