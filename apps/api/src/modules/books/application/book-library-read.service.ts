import type {
  BookView,
  FavoritesSummaryView,
  LibraryBooksQuery,
  LibraryOverviewQuery,
  LibraryOverviewView,
  LibraryQuickCounts,
  LibraryQuickCountsQuery,
  OwnershipStatus,
  Paginator,
  RecentPurchaseStores,
} from "@app/shared";

import { toTagView } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { ActiveReadingView } from "../domain/library-overview.js";

import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { GenresService } from "../../genres/index.js";
import { buildLibraryBookFilter } from "../domain/library-book-filter.js";
import {
  buildActiveReadingView,
  intersectOwnership,
  LIBRARY_OVERVIEW,
} from "../domain/library-overview.js";
import { buildLibraryQuickCountFilters } from "../domain/library-quick-counts.js";
import { BookLibraryReadRepository } from "../infrastructure/book-library-read.repository.js";
import { normalizeSearchQuery } from "../infrastructure/book-search.js";
import { BookViewAssembler } from "./book-view-assembler.js";

@Injectable()
export class BookLibraryReadService {
  constructor(
    private readonly libraryReadRepository: BookLibraryReadRepository,
    private readonly viewAssembler: BookViewAssembler,
    private readonly genresService: GenresService,
  ) {}

  favoritesSummary(userId: string): Promise<FavoritesSummaryView> {
    return this.libraryReadRepository.favoritesSummary({
      finishedStatuses: LIBRARY_OVERVIEW.finishedStatuses,
      readingStatuses: LIBRARY_OVERVIEW.readingInProgressStatuses,
      userId,
      wantToReadStatuses: LIBRARY_OVERVIEW.wantToReadStatuses,
    });
  }

  async list({
    query,
    userId,
  }: {
    query: LibraryBooksQuery;
    userId: string;
  }): Promise<Paginator<BookView>> {
    const { pageNumber, pageSize, sort } = query;
    const { search, searchGenreKeys } = await this.resolveSearch(query.q);
    const filter = buildLibraryBookFilter({ query, search, searchGenreKeys, userId });

    const [books, totalCount, toBookView] = await Promise.all([
      this.libraryReadRepository.listForLibrary({
        filter,
        sort,
        ...pageSlice({ pageNumber, pageSize }),
      }),
      this.libraryReadRepository.countForLibrary({ filter }),
      this.viewAssembler.forUser(userId),
    ]);

    return buildPaginator({
      items: books.map((book) => toBookView(book)),
      pageNumber,
      pageSize,
      totalCount,
    });
  }

  async overview({
    query,
    userId,
  }: {
    query: LibraryOverviewQuery;
    userId: string;
  }): Promise<LibraryOverviewView> {
    const ownershipStatuses = query.owner;
    const [summary, activeReading, genreShare, topTags, recentBooks, toBookView] =
      await Promise.all([
        this.buildOverviewSummary({ ownershipStatuses, publisherId: query.publisher, userId }),
        this.buildActiveReading({ ownershipStatuses, userId }),
        this.libraryReadRepository.topGenreKeys({
          limit: LIBRARY_OVERVIEW.topLimit,
          ownershipStatuses,
          userId,
        }),
        this.libraryReadRepository.topTags({
          limit: LIBRARY_OVERVIEW.topLimit,
          ownershipStatuses,
          userId,
        }),
        this.libraryReadRepository.listRecentlyAdded({
          ownershipStatuses,
          take: LIBRARY_OVERVIEW.recentLimit,
          userId,
        }),
        this.viewAssembler.forUser(userId),
      ]);

    const genreNames = await this.genresService.findNamesByKeys(
      genreShare.genres.map((genre) => genre.key),
    );
    const nameByKey = new Map(genreNames.map((genre) => [genre.key, genre.name]));
    const topGenres = genreShare.genres.map((genre) => ({
      count: genre.count,
      key: genre.key,
      name: nameByKey.get(genre.key) ?? genre.key,
    }));

    return {
      activeReading,
      genreAssignmentsTotal: genreShare.assignmentsTotal,
      recentlyAdded: recentBooks.map((book) => toBookView(book)),
      summary,
      topGenres,
      topTags: topTags.map((tag) => ({ ...toTagView(tag), count: tag.count })),
    };
  }

  async quickCounts({
    query,
    userId,
  }: {
    query: LibraryQuickCountsQuery;
    userId: string;
  }): Promise<LibraryQuickCounts> {
    const { search, searchGenreKeys } = await this.resolveSearch(query.q);
    const filter = buildLibraryBookFilter({ query, search, searchGenreKeys, userId });
    return this.libraryReadRepository.countQuickFilters({
      filters: buildLibraryQuickCountFilters({ filter, scope: query.scope }),
    });
  }

  recentPurchaseStores({
    limit,
    userId,
  }: {
    limit: number;
    userId: string;
  }): Promise<RecentPurchaseStores> {
    return this.libraryReadRepository.recentPurchaseStores({ limit, userId });
  }

  private async buildActiveReading({
    ownershipStatuses,
    userId,
  }: {
    ownershipStatuses?: OwnershipStatus[];
    userId: string;
  }): Promise<ActiveReadingView> {
    const activeBooks = await this.libraryReadRepository.listActiveReading({
      ownershipStatuses,
      statuses: LIBRARY_OVERVIEW.readingInProgressStatuses,
      userId,
    });
    return buildActiveReadingView(activeBooks);
  }

  private async buildOverviewSummary({
    ownershipStatuses,
    publisherId,
    userId,
  }: {
    ownershipStatuses?: OwnershipStatus[];
    publisherId?: string;
    userId: string;
  }): Promise<LibraryOverviewView["summary"]> {
    const publisherIds = publisherId === undefined ? undefined : [publisherId];
    const [
      total,
      reading,
      finished,
      favorites,
      wantToRead,
      series,
      solo,
      wantToBuy,
      inTransit,
      borrowed,
      authorsCount,
      physicallyAvailable,
      seriesCount,
    ] = await Promise.all([
      this.libraryReadRepository.countByUser({ ownershipStatuses, publisherId, userId }),
      this.libraryReadRepository.countByReadingStatuses({
        ownershipStatuses,
        publisherId,
        statuses: LIBRARY_OVERVIEW.readingInProgressStatuses,
        userId,
      }),
      this.libraryReadRepository.countByReadingStatuses({
        ownershipStatuses,
        publisherId,
        statuses: LIBRARY_OVERVIEW.finishedStatuses,
        userId,
      }),
      this.libraryReadRepository.countFavorites({ ownershipStatuses, publisherId, userId }),
      this.libraryReadRepository.countByReadingStatuses({
        ownershipStatuses,
        publisherId,
        statuses: LIBRARY_OVERVIEW.wantToReadStatuses,
        userId,
      }),
      this.libraryReadRepository.countForLibrary({
        filter: { bookType: "series_part", ownershipStatuses, publisherIds, userId },
      }),
      this.libraryReadRepository.countForLibrary({
        filter: { bookType: "solo", ownershipStatuses, publisherIds, userId },
      }),
      this.libraryReadRepository.countByUser({
        ownershipStatuses: LIBRARY_OVERVIEW.wantToBuyStatuses,
        publisherId,
        userId,
      }),
      this.libraryReadRepository.countByUser({
        ownershipStatuses: LIBRARY_OVERVIEW.inTransitStatuses,
        publisherId,
        userId,
      }),
      this.libraryReadRepository.countByUser({
        ownershipStatuses: LIBRARY_OVERVIEW.borrowedStatuses,
        publisherId,
        userId,
      }),
      this.libraryReadRepository.countDistinctAuthors({ ownershipStatuses, publisherId, userId }),
      this.libraryReadRepository.countByUser({
        ownershipStatuses: intersectOwnership({
          allowed: LIBRARY_OVERVIEW.physicalOwnershipStatuses,
          scope: ownershipStatuses,
        }),
        publisherId,
        userId,
      }),
      this.libraryReadRepository.countDistinctSeries({ ownershipStatuses, publisherId, userId }),
    ]);

    return {
      authorsCount,
      borrowed,
      favorites,
      finished,
      inTransit,
      physicallyAvailable,
      reading,
      series,
      seriesCount,
      solo,
      total,
      wantToBuy,
      wantToRead,
    };
  }

  private async resolveSearch(
    rawSearch: string | undefined,
  ): Promise<{ search: string | undefined; searchGenreKeys: string[] | undefined }> {
    const search = normalizeSearchQuery(rawSearch);
    if (search === undefined) {
      return { search, searchGenreKeys: undefined };
    }
    return { search, searchGenreKeys: await this.genresService.searchKeys(search) };
  }
}
