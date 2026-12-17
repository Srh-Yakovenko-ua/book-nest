"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { TitleLeaf } from "@/components/title-leaf";
import { Skeleton } from "@/components/ui/skeleton";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { toCollectionPresence, withPresenceRetry } from "@/lib/collection-presence";
import { collectionResultsStatus } from "@/lib/collection-results";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { GenresListState } from "../model/genres-list-state";

import { useGenreFacets } from "../api/use-genre-facets";
import { useGenreSummary } from "../api/use-genre-summary";
import { useGenresList } from "../api/use-genres-list";
import { useGenresOverview } from "../api/use-genres-overview";
import { hasGenreInsights } from "../model/genre-insights";
import { genresListState } from "../model/genres-list-state";
import { GENRES_QUERY } from "../model/genres-query";
import { useGenreSummaryCards } from "../model/use-genre-summary-cards";
import { useGenresFilterChips } from "../model/use-genres-filter-chips";
import { useGenresQuery } from "../model/use-genres-query";
import { GenresContent } from "./genres-content";
import {
  GenresInsightsPanel,
  GenresInsightsSidebar,
  GenresInsightsSidebarSkeleton,
} from "./genres-insights";
import { GenresSummaryCards, GenresSummaryPanel } from "./genres-summary";
import { type GenresResults, GenresToolbar } from "./genres-toolbar";

const GENRES_PAGE = {
  addFirstBookPath: BOOK_CREATE_PATH,
  libraryPath: "/books",
} as const;

export function Genres() {
  const t = useTranslations("genres.page");
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);
  const router = useRouter();
  const query = useGenresQuery();
  const list = useGenresList(query.listParams);
  const [hasListSettled, setHasListSettled] = useState(false);
  const facets = useGenreFacets(query.datasetParams);
  const summary = useGenreSummary();
  const overview = useGenresOverview();
  const summaryCards = useGenreSummaryCards(summary.data);
  const summaryError = summary.isLoadingError ? { onRetry: () => void summary.refetch() } : null;
  const libraryPresence = withPresenceRetry({
    presence: toCollectionPresence({
      query: summary,
      total: (data) => data.libraryBooksCount,
    }),
    wrapRetry: withRetryFocus,
  });
  const filterChips = useGenresFilterChips({
    groups: { data: facets.data?.groups, isPending: facets.isPending },
    query,
  });

  if (!hasListSettled && !list.isPending) setHasListSettled(true);

  const listState = genresListState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    list,
  });
  const insights =
    overview.data !== undefined && hasGenreInsights(overview.data) ? overview.data : null;
  const chrome = collectionChrome({
    baseTotal: summary.data?.usedGenresCount,
    hasQuery: query.hasActiveFilters || query.hasActiveSearch,
  });
  const results: GenresResults = {
    counts: list.isLoadingError
      ? {}
      : {
          baseTotal: summary.data?.usedGenresCount,
          filteredTotal: list.data?.pages[0]?.totalCount,
          loadedCount: list.data?.pages.reduce((count, page) => count + page.items.length, 0),
        },
    status: collectionResultsStatus(list),
  };

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    query.clearAll();
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-[clamp(1.875rem,4vw,2.75rem)] leading-tight font-semibold text-ink">
            {t("title")}
          </h1>
          <TitleLeaf />
        </div>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
          {t("subtitle")}
        </p>
      </header>

      {chrome.showMetrics ? (
        <GenresSummaryCards
          cards={summaryCards}
          error={summaryError}
          isLoading={summary.isPending}
        />
      ) : null}

      <div className="flex flex-col gap-2.5 empty:hidden sm:hidden">
        {chrome.showMetrics ? (
          <GenresSummaryPanel
            cards={summaryCards}
            error={summaryError}
            isLoading={summary.isPending}
          />
        ) : null}
        {overview.isPending ? <Skeleton className="h-11 w-full rounded-xl" /> : null}
        {insights === null ? null : <GenresInsightsPanel overview={insights} />}
      </div>

      {toolbarSlot(listState)}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("resultsTitle")}
          </h2>
          <GenresContent
            libraryPresence={libraryPresence}
            onAddFirstBook={() => router.push(GENRES_PAGE.addFirstBookPath)}
            onClearAll={() => {
              clearAll();
              searchInputRef.current?.focus();
            }}
            onClearSearch={() => {
              query.clearSearch();
              searchInputRef.current?.focus();
            }}
            onLoadMore={() => void list.fetchNextPage()}
            onOpenLibrary={() => router.push(GENRES_PAGE.libraryPath)}
            onRetry={withRetryFocus(() => void list.refetch())}
            retryButtonRef={retryButtonRef}
            state={listState}
          />
        </div>
        {sidebarSlot()}
      </div>
    </div>
  );

  function sidebarSlot(): ReactNode {
    if (overview.isPending) return <GenresInsightsSidebarSkeleton />;
    if (insights === null) return null;
    return <GenresInsightsSidebar overview={insights} />;
  }

  function toolbarSlot(state: GenresListState): ReactNode {
    if (!hasListSettled && list.data === undefined && list.isPending) {
      return (
        <CollectionToolbarSkeleton
          filters
          quickFilters={GENRES_QUERY.quickFilters.length}
          results
          search
          sort
          variant="full"
        />
      );
    }
    if (state.kind === "empty" && state.reason === "library") return null;
    return (
      <GenresToolbar
        facets={{ data: facets.data, isPending: facets.isPending }}
        filterChips={filterChips}
        focusFallbackRef={resultsHeadingRef}
        onClearAll={clearAll}
        query={query}
        results={results}
        searchInputRef={searchInputRef}
        searchResetKey={searchResetKey}
      />
    );
  }
}
