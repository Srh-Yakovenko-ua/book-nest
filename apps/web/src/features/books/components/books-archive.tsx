"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { EmptyStateEntry } from "@/lib/empty-states";

import { useGenres } from "@/features/genres";
import { Link } from "@/i18n/navigation";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";

import type { LibraryPresence } from "../api/use-library-presence";
import type { LibraryBook } from "../model/library-book";
import type { LibraryPublisherContext, LibraryScope } from "../model/library-query";

import { useBookFacets } from "../api/use-book-facets";
import { useLibraryBooks } from "../api/use-books";
import { useLibraryOverview } from "../api/use-library-overview";
import { useLibraryQuickCounts } from "../api/use-library-quick-counts";
import { useSelectedTagsLookup } from "../api/use-tags-search";
import { useUnreadBookSave } from "../api/use-unread-book-save";
import { useLibraryActions } from "../hooks/use-library-actions";
import { useLibraryBookLabels } from "../hooks/use-library-book-labels";
import { toLibraryBook } from "../model/library-book";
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

type BooksArchiveProps = {
  emptyState: EmptyStateEntry;
  emptyStatePrecondition?: LibraryPresence;
  errorState: EmptyStateEntry;
  onAddBook?: () => void;
  onEmptySecondary?: () => void;
  publisherContext?: LibraryPublisherContext;
  renderHeader?: (summaryOwner: SummaryErrorOwner) => ReactNode;
  scope: Exclude<LibraryScope, "favorites">;
  sidebar?: ReactNode;
};

type SummaryErrorOwner = ReturnType<typeof summaryErrorOwner>;

export function BooksArchive({
  emptyState,
  emptyStatePrecondition,
  errorState,
  onAddBook,
  onEmptySecondary,
  publisherContext,
  renderHeader,
  scope,
  sidebar,
}: BooksArchiveProps) {
  const t = useTranslations("books.library");
  const tCover = useTranslations("books.cover");

  const library = useLibraryQuery(scope, publisherContext);
  const booksQuery = useLibraryBooks(library.listParams);
  const hasUnreadSave = useUnreadBookSave({ read: booksQuery });
  const { data, fetchNextPage } = booksQuery;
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
    scope,
    setState: library.setState,
    state: library.state,
  });

  const pages = data?.pages ?? [];
  const books: LibraryBook[] = pages
    .flatMap((page) => page.items)
    .map((book) => toLibraryBook(book, labels));
  const baseTotal = overview.data?.summary.total;
  const contentState = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: { hasFilters: library.hasActiveFilters, hasSearch: library.hasActiveSearch },
    loadedCount: data === undefined ? undefined : books.length,
    pageCount: data?.pages.length,
    request: toContentRequest(booksQuery),
  });
  const summaryOwner = summaryErrorOwner({
    listFailed: booksQuery.isLoadingError,
    summaryFailed: overview.isLoadingError,
  });

  function retryList() {
    retryFailedQueries([booksQuery, quickCounts, facets]);
  }

  function retryInitialError() {
    if (summaryOwner === "collection") {
      retryFailedQueries([booksQuery, overview]);
      return;
    }
    retryList();
  }

  return (
    <LibraryArchiveView
      actions={actions}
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
      baseTotal={baseTotal}
      books={books}
      contentState={contentState}
      coverViewLabel={tCover("viewer.open")}
      emptyState={emptyState}
      emptyStatePrecondition={emptyStatePrecondition}
      errorState={errorState}
      filterChips={filterChips}
      filteredTotal={pages[0]?.totalCount}
      hasActiveFilters={library.hasActiveFilters}
      hasActiveSearch={library.hasActiveSearch}
      hasUnreadSave={hasUnreadSave}
      header={renderHeader?.(summaryOwner)}
      invalidRange={library.invalidRange}
      linkComponent={Link}
      loadMoreErrorLabel={t("loadMoreError")}
      onAddBook={onAddBook}
      onClearAll={library.clearAll}
      onClearSearch={library.clearSearch}
      onEmptySecondary={onEmptySecondary}
      onLoadMore={() => void fetchNextPage()}
      onRetry={retryInitialError}
      onRetryRefetch={retryList}
      onSearch={library.setSearch}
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
      search={library.state.q}
      showPublisher={publisherContext === undefined}
      sidebar={sidebar}
      sort={library.sort}
      sortDefault={library.sortDefault}
      view={library.view}
    />
  );
}
