import type {
  LibraryPublisherDetail,
  LibraryPublisherListItem,
  LibraryPublisherOverview,
  LibraryPublishersQuickCounts,
  LibraryPublishersSummary,
  Paginator,
  PublisherDuplicateCandidate,
  PublisherMergeResult,
  PublisherView,
} from "@app/shared";

import {
  CatalogLocaleSchema,
  LibraryPublisherDetailQuerySchema,
  LibraryPublishersQuerySchema,
  LibraryPublishersQuickCountsQuerySchema,
  LibraryPublishersQuickFilterSchema,
  LibraryPublishersSummaryQuerySchema,
  MergePublisherInputSchema,
  PublisherDuplicateCandidatesQuerySchema,
  PublisherSearchPaginationQuerySchema,
  RecentPublishersQuerySchema,
  UpdatePublisherInputSchema,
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
  ApiForbiddenResponse,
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
import { MUTATION_THROTTLE, READ_THROTTLE } from "../../../core/throttle.js";
import { CurrentUser, JwtProtected } from "../../auth/index.js";
import { PublishersService } from "../application/publishers.service.js";
import { LibraryPublisherDetailQueryDto } from "./input-dto/library-publisher-detail-query.input-dto.js";
import { LibraryPublishersQueryDto } from "./input-dto/library-publishers-query.input-dto.js";
import { LibraryPublishersQuickCountsQueryDto } from "./input-dto/library-publishers-quick-counts-query.input-dto.js";
import { LibraryPublishersSummaryQueryDto } from "./input-dto/library-publishers-summary-query.input-dto.js";
import { MergePublisherDto } from "./input-dto/merge-publisher.input-dto.js";
import { PublisherDuplicateCandidatesQueryDto } from "./input-dto/publisher-duplicate-candidates-query.input-dto.js";
import { PublisherSearchPaginationQueryDto } from "./input-dto/publisher-search-query.input-dto.js";
import { RecentPublishersQueryDto } from "./input-dto/recent-publishers-query.input-dto.js";
import { UpdatePublisherDto } from "./input-dto/update-publisher.input-dto.js";
import { LibraryPublisherDetailDto } from "./view-dto/library-publisher-detail.view-dto.js";
import { LibraryPublisherOverviewDto } from "./view-dto/library-publisher-overview.view-dto.js";
import { LibraryPublishersPageDto } from "./view-dto/library-publishers-page.view-dto.js";
import { LibraryPublishersQuickCountsDto } from "./view-dto/library-publishers-quick-counts.view-dto.js";
import { LibraryPublishersSummaryDto } from "./view-dto/library-publishers-summary.view-dto.js";
import { PaginatedPublishersDto } from "./view-dto/paginated-publishers.view-dto.js";
import { PublisherDuplicateCandidateDto } from "./view-dto/publisher-duplicate-candidate.view-dto.js";
import { PublisherMergeResultDto } from "./view-dto/publisher-merge-result.view-dto.js";
import { PublisherViewDto } from "./view-dto/publisher.view-dto.js";

@ApiTags("publishers")
@Controller("api/publishers")
export class PublishersController {
  constructor(private readonly publishersService: PublishersService) {}
  @ApiOkResponse({
    description: "Aggregate publisher metrics over the current user library",
    type: LibraryPublishersSummaryDto,
  })
  @ApiOperation({ summary: "Get the publishers summary for the current user library" })
  @ApiQuery({ enum: CatalogLocaleSchema.options, name: "locale", required: false })
  @Get("library/summary")
  @JwtProtected()
  librarySummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(LibraryPublishersSummaryQuerySchema))
    query: LibraryPublishersSummaryQueryDto,
  ): Promise<LibraryPublishersSummary> {
    return this.publishersService.librarySummary({ locale: query.locale, userId: user.id });
  }
  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiOkResponse({
    description:
      "How many publishers each library quick filter would show under the given search and advanced filters, ignoring the selected quick filter",
    type: LibraryPublishersQuickCountsDto,
  })
  @ApiOperation({ summary: "Count the current user library publishers per quick filter" })
  @Get("library/quick-counts")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  libraryQuickCounts(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(LibraryPublishersQuickCountsQuerySchema))
    query: LibraryPublishersQuickCountsQueryDto,
  ): Promise<LibraryPublishersQuickCounts> {
    return this.publishersService.libraryQuickCounts({ query, userId: user.id });
  }
  @ApiOkResponse({
    description: "A page of publishers represented in the current user library",
    type: LibraryPublishersPageDto,
  })
  @ApiOperation({ summary: "List publishers the current user has books for, with stats" })
  @ApiQuery({ name: "search", required: false })
  @ApiQuery({ name: "pageNumber", required: false })
  @ApiQuery({ name: "pageSize", required: false })
  @ApiQuery({ enum: ["all", "ua", "foreign", "unknown"], name: "geography", required: false })
  @ApiQuery({ enum: ["all", "global", "custom"], name: "source", required: false })
  @ApiQuery({ enum: LibraryPublishersQuickFilterSchema.options, name: "filter", required: false })
  @ApiQuery({ name: "hasBooksToBuy", required: false })
  @ApiQuery({ name: "hasSeries", required: false })
  @ApiQuery({ name: "hasRatedBooks", required: false })
  @ApiQuery({ name: "hasWantToRead", required: false })
  @ApiQuery({ name: "hasQueue", required: false })
  @ApiQuery({
    enum: ["name", "booksCount", "readCount", "wantToBuyCount", "averageRating", "lastBookAddedAt"],
    name: "sort",
    required: false,
  })
  @ApiQuery({ enum: ["asc", "desc"], name: "order", required: false })
  @ApiQuery({ enum: CatalogLocaleSchema.options, name: "locale", required: false })
  @Get("library")
  @JwtProtected()
  libraryList(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(LibraryPublishersQuerySchema)) query: LibraryPublishersQueryDto,
  ): Promise<Paginator<LibraryPublisherListItem>> {
    return this.publishersService.libraryList({ query, userId: user.id });
  }
  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiOkResponse({
    description:
      "Publishers that already cover this name, ordered exact, then alias, then strong suggestions",
    isArray: true,
    type: PublisherDuplicateCandidateDto,
  })
  @ApiOperation({ summary: "List publishers that would duplicate the given publisher name" })
  @ApiQuery({ name: "name" })
  @ApiQuery({ name: "excludePublisherId", required: false })
  @ApiQuery({ enum: CatalogLocaleSchema.options, name: "locale", required: false })
  @Get("duplicate-candidates")
  @JwtProtected()
  @Throttle(READ_THROTTLE)
  duplicateCandidates(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(PublisherDuplicateCandidatesQuerySchema))
    query: PublisherDuplicateCandidatesQueryDto,
  ): Promise<PublisherDuplicateCandidate[]> {
    return this.publishersService.duplicateCandidates({
      excludePublisherId: query.excludePublisherId,
      locale: query.locale,
      name: query.name,
      userId: user.id,
    });
  }
  @ApiOkResponse({
    description: "Publishers the current user recently used in their own books",
    isArray: true,
    type: PublisherViewDto,
  })
  @ApiOperation({ summary: "List recently used publishers for the current user" })
  @ApiQuery({ name: "limit", required: false })
  @ApiQuery({ enum: CatalogLocaleSchema.options, name: "locale", required: false })
  @Get("recent")
  @JwtProtected()
  recent(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(RecentPublishersQuerySchema)) query: RecentPublishersQueryDto,
  ): Promise<PublisherView[]> {
    return this.publishersService.recent({
      limit: query.limit,
      locale: query.locale,
      userId: user.id,
    });
  }
  @ApiOkResponse({
    description: "A page of publishers visible to the current user",
    type: PaginatedPublishersDto,
  })
  @ApiOperation({ summary: "Search publishers (global seeds + own custom)" })
  @ApiQuery({ name: "search", required: false })
  @ApiQuery({ name: "pageNumber", required: false })
  @ApiQuery({ name: "pageSize", required: false })
  @ApiQuery({ enum: CatalogLocaleSchema.options, name: "locale", required: false })
  @Get()
  @JwtProtected()
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodQueryPipe(PublisherSearchPaginationQuerySchema))
    query: PublisherSearchPaginationQueryDto,
  ): Promise<Paginator<PublisherView>> {
    return this.publishersService.search(user.id, query);
  }
  @ApiNotFoundResponse({ description: "Publisher not found or not visible to the current user" })
  @ApiOkResponse({
    description: "The publisher with the current user library stats",
    type: LibraryPublisherDetailDto,
  })
  @ApiOperation({ summary: "Get a publisher with the current user library stats" })
  @ApiParam({ name: "publisherId" })
  @ApiQuery({ enum: CatalogLocaleSchema.options, name: "locale", required: false })
  @Get(":publisherId/library-detail")
  @JwtProtected()
  libraryDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param("publisherId", ParseUUIDPipe) publisherId: string,
    @Query(new ZodQueryPipe(LibraryPublisherDetailQuerySchema))
    query: LibraryPublisherDetailQueryDto,
  ): Promise<LibraryPublisherDetail> {
    return this.publishersService.libraryDetail({
      locale: query.locale,
      publisherId,
      userId: user.id,
    });
  }
  @ApiNotFoundResponse({ description: "Publisher not found or not visible to the current user" })
  @ApiOkResponse({
    description: "Preview blocks of the current user books from this publisher",
    type: LibraryPublisherOverviewDto,
  })
  @ApiOperation({ summary: "Get the publisher overview for the current user library" })
  @ApiParam({ name: "publisherId" })
  @Get(":publisherId/library-overview")
  @JwtProtected()
  libraryOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Param("publisherId", ParseUUIDPipe) publisherId: string,
  ): Promise<LibraryPublisherOverview> {
    return this.publishersService.libraryOverview({ publisherId, userId: user.id });
  }

  @ApiBadRequestResponse({
    description: "Validation failed or both ids point at the same publisher",
  })
  @ApiBody({ type: MergePublisherDto })
  @ApiConflictResponse({ description: "The source publisher still has linked books" })
  @ApiForbiddenResponse({ description: "Global publishers cannot be merged away" })
  @ApiNotFoundResponse({ description: "Source or target publisher not found" })
  @ApiOkResponse({
    description: "The target publisher and how many books were moved onto it",
    type: PublisherMergeResultDto,
  })
  @ApiOperation({
    summary: "Merge a custom publisher into another visible publisher and delete the source",
  })
  @ApiParam({ name: "sourcePublisherId" })
  @HttpCode(HTTP_STATUS.OK)
  @JwtProtected()
  @Post(":sourcePublisherId/merge")
  @Throttle(MUTATION_THROTTLE)
  mergeCustom(
    @CurrentUser() user: AuthenticatedUser,
    @Param("sourcePublisherId", ParseUUIDPipe) sourcePublisherId: string,
    @Body(new ZodBodyPipe(MergePublisherInputSchema)) body: MergePublisherDto,
  ): Promise<PublisherMergeResult> {
    return this.publishersService.mergeCustom({
      sourcePublisherId,
      targetPublisherId: body.targetPublisherId,
      userId: user.id,
    });
  }

  @ApiBadRequestResponse({ description: "Validation failed" })
  @ApiBody({ type: UpdatePublisherDto })
  @ApiConflictResponse({ description: "A publisher with this name already exists" })
  @ApiForbiddenResponse({ description: "Global publishers cannot be edited" })
  @ApiNotFoundResponse({ description: "Publisher not found" })
  @ApiOkResponse({
    description: "The updated custom publisher with the current user library stats",
    type: LibraryPublisherDetailDto,
  })
  @ApiOperation({ summary: "Edit a custom publisher owned by the current user" })
  @ApiParam({ name: "publisherId" })
  @JwtProtected()
  @Patch(":publisherId")
  @Throttle(MUTATION_THROTTLE)
  updateCustom(
    @CurrentUser() user: AuthenticatedUser,
    @Param("publisherId", ParseUUIDPipe) publisherId: string,
    @Body(new ZodBodyPipe(UpdatePublisherInputSchema)) body: UpdatePublisherDto,
  ): Promise<LibraryPublisherDetail> {
    return this.publishersService.updateCustom({ input: body, publisherId, userId: user.id });
  }
  @ApiConflictResponse({
    description:
      "The publisher still has linked books, active or in the trash; details carry activeBookCount and trashedBookCount",
  })
  @ApiForbiddenResponse({ description: "Global publishers cannot be deleted" })
  @ApiNoContentResponse({ description: "The custom publisher was deleted" })
  @ApiNotFoundResponse({ description: "Publisher not found" })
  @ApiOperation({ summary: "Delete a custom publisher owned by the current user" })
  @ApiParam({ name: "publisherId" })
  @Delete(":publisherId")
  @HttpCode(HTTP_STATUS.NO_CONTENT)
  @JwtProtected()
  @Throttle(MUTATION_THROTTLE)
  deleteCustom(
    @CurrentUser() user: AuthenticatedUser,
    @Param("publisherId", ParseUUIDPipe) publisherId: string,
  ): Promise<void> {
    return this.publishersService.deleteCustom({ publisherId, userId: user.id });
  }
}
