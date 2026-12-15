"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { EmptyStateEntry } from "@/lib/empty-states";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { useGenres } from "@/features/genres";
import { Link } from "@/i18n/navigation";

import type { LibraryPresence } from "../api/use-library-presence";
import type { LibraryBook } from "../model/library-book";
import type { LibraryPublisherContext, LibraryScope } from "../model/library-query";

import { useBookFacets } from "../api/use-book-facets";
import { useLibraryBooks } from "../api/use-books";
import { useLibraryOverview } from "../api/use-library-overview";
import { useLibraryQuickCounts } from "../api/use-library-quick-counts";
import { useSelectedTagsLookup } from "../api/use-tags-search";
import { useLibraryActions } from "../hooks/use-library-actions";
import { useLibraryBookLabels } from "../hooks/use-library-book-labels";
import { toLibraryBook } from "../model/library-book";
import { LIBRARY_SORT_ORDER } from "../model/library-query";
import {
  activeQuickFilter,
  quickFilterPatch,
  toLibraryQuickCountsParams,
} from "../model/library-quick-filters";
import { useLibraryFilterChips } from "../model/use-library-filter-chips";
import { useLibraryQuery } from "../model/use-library-query";
import { LibraryAdvancedFilters } from "./library-advanced-filters";
import { LibraryArchiveView } from "./library-archive-view";
import { LibraryQuickFilters } from "./library-quick-filters";
import { LibrarySearchInput } from "./library-search-input";

type BooksArchiveProps = {
  emptyState: EmptyStateEntry;
  emptyStatePrecondition?: LibraryPresence;
  errorState: EmptyStateEntry;
  header?: ReactNode;
  onAddBook: () => void;
  onEmptySecondary?: () => void;
  publisherContext?: LibraryPublisherContext;
  scope: Exclude<LibraryScope, "favorites">;
  sidebar?: ReactNode;
};

export function BooksArchive({
  emptyState,
  emptyStatePrecondition,
  errorState,
  header,
  onAddBook,
  onEmptySecondary,
  publisherContext,
  scope,
  sidebar,
}: BooksArchiveProps) {
  const t = useTranslations("books.library");
  const tCover = useTranslations("books.cover");
  const tSortOptions = useTranslations("books.library.sort.options");

  const library = useLibraryQuery(scope, publisherContext);
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isLoadingError,
    isPending,
    isPlaceholderData,
    isRefetchError,
    isRefetching,
    refetch,
  } = useLibraryBooks(library.listParams);
  const quickCounts = useLibraryQuickCounts(toLibraryQuickCountsParams(library.listParams, scope));
  const overview = useLibraryOverview(scope, publisherContext);
  const genres = useGenres();
  const facets = useBookFacets(scope, "", publisherContext);
  const selectedTags = useSelectedTagsLookup(library.state.tag);
  const [entityLabels, setEntityLabels] = useState<Record<string, string>>({});

  const actions = useLibraryActions();
  const labels = useLibraryBookLabels();

  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const authorNameById = new Map(
    (facets.data?.authors ?? []).map((author) => [author.id, author.name]),
  );

  function rememberEntity(id: string, name: string) {
    setEntityLabels((prev) => (prev[id] === name ? prev : { ...prev, [id]: name }));
  }

  function resolveEntityName(id: string): string | undefined {
    return entityLabels[id] ?? selectedTags.tags.get(id)?.name;
  }

  const filterChips = useLibraryFilterChips({
    labelSources: {
      authorName: (id) => authorNameById.get(id),
      genreName: (key) => genreNameByKey.get(key),
      pending: {
        authors: facets.isPending,
        genres: genres.isPending,
        tags: selectedTags.isPending,
      },
      resolveEntityName,
      resolveTag: (id) => selectedTags.tags.get(id),
    },
    setState: library.setState,
    state: library.state,
  });

  const pages = data?.pages ?? [];
  const totalCount = pages[0]?.totalCount ?? 0;
  const books: LibraryBook[] = pages
    .flatMap((page) => page.items)
    .map((book) => toLibraryBook(book, labels));
  const summary = overview.data?.summary;

  const noSearchResultsState: EmptyStateEntry = {
    desc: t("noSearchResults.description"),
    illu: "empty-search",
    illuSize: "sm",
    primary: { icon: "x", label: t("noSearchResults.clearSearch") },
    title: t("noSearchResults.title"),
  };

  const noFilteredResultsState: EmptyStateEntry = {
    desc: t("noFilteredResults.description"),
    illu: "empty-search",
    primary: { icon: "x", label: t("noFilteredResults.clearFilters") },
    secondary: { icon: "refresh", label: t("noFilteredResults.clearAll") },
    title: t("noFilteredResults.title"),
  };

  return (
    <LibraryArchiveView
      actions={actions}
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={library.clearAll} />}
      advancedFilters={
        <LibraryAdvancedFilters
          onRememberEntity={rememberEntity}
          publisherContext={publisherContext}
          resolveEntityName={resolveEntityName}
          scope={scope}
          setState={library.setState}
          state={library.state}
        />
      }
      allShownLabel={t("allShown")}
      books={books}
      counterLabel={t("counter", { shown: books.length, total: totalCount })}
      coverViewLabel={tCover("viewer.open")}
      emptyState={emptyState}
      emptyStatePrecondition={emptyStatePrecondition}
      errorState={errorState}
      hasActiveFilters={library.hasActiveFilters}
      hasActiveSearch={library.hasActiveSearch}
      hasNextPage={hasNextPage}
      header={header}
      invalidRange={library.invalidRange}
      isError={isLoadingError}
      isFetchingNextPage={isFetchingNextPage}
      isLoadMoreError={isFetchNextPageError}
      isPending={isPending}
      isRefreshing={isPlaceholderData}
      libraryTotal={summary?.total ?? 0}
      libraryTotalLoading={overview.isPending || overview.isLoadingError}
      linkComponent={Link}
      loadingLabel={t("loading")}
      loadMoreErrorLabel={t("loadMoreError")}
      noFilteredResultsState={noFilteredResultsState}
      noSearchResultsState={noSearchResultsState}
      onAddBook={onAddBook}
      onClearAll={library.clearAll}
      onClearFilters={library.clearFilters}
      onClearSearch={library.clearSearch}
      onEmptySecondary={onEmptySecondary}
      onLoadMore={() => void fetchNextPage()}
      onRetry={() => void refetch()}
      onSortChange={library.setSort}
      onViewChange={library.setView}
      quickFilters={
        <LibraryQuickFilters
          counts={quickCounts.data}
          countsPending={quickCounts.isLoading}
          onSelect={(key) => void library.setState(quickFilterPatch(key))}
          scope={scope}
          value={activeQuickFilter(library.state)}
        />
      }
      refetchError={
        isRefetchError ? { isRetrying: isRefetching, onRetry: () => void refetch() } : null
      }
      searchControl={
        <LibrarySearchInput
          onClear={library.clearSearch}
          onSearch={library.setSearch}
          value={library.state.q}
        />
      }
      showPublisher={publisherContext === undefined}
      sidebar={sidebar}
      sort={library.sort}
      sortLabel={t("sort.label")}
      sortOptions={LIBRARY_SORT_ORDER.map((value) => ({ label: tSortOptions(value), value }))}
      view={library.view}
      viewLabels={{ grid: t("view.grid"), label: t("view.label"), list: t("view.list") }}
    />
  );
}
