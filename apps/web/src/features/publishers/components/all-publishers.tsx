"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { collectionResultsStatus } from "@/lib/collection-results";

import { usePublisherQuickCounts } from "../api/use-publisher-quick-counts";
import { usePublisherSummary } from "../api/use-publisher-summary";
import { usePublishersList } from "../api/use-publishers-list";
import { buildMissingPublisherBooksHref } from "../model/missing-publisher-books-href";
import {
  resolvePublishersArchiveState,
  resolvePublishersEmptyEntry,
} from "../model/publisher-archive-state";
import {
  PUBLISHERS_BOOLEAN_FILTERS,
  PUBLISHERS_QUERY_DEFAULTS,
  toPublishersQuickCountsParams,
} from "../model/publisher-query";
import { usePublisherQuery } from "../model/use-publisher-query";
import { AllPublishersView } from "./all-publishers-view";
import { hasPublisherInsights, PublisherInsights } from "./publisher-insights";
import { PublisherOverviewPanel } from "./publisher-overview-panel";
import { PublisherSummaryCards, usePublisherSummaryCards } from "./publisher-summary-cards";
import { type PublisherResults, PublisherToolbar } from "./publisher-toolbar";
import { PublishersContent } from "./publishers-content";

export function AllPublishers() {
  const t = useTranslations("publishers");
  const router = useRouter();
  const query = usePublisherQuery();
  const list = usePublishersList(query.listQuery);
  const quickCounts = usePublisherQuickCounts(toPublishersQuickCountsParams(query.listQuery));
  const summary = usePublisherSummary();
  const summaryCards = usePublisherSummaryCards(summary.data);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);

  const state = resolvePublishersArchiveState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    list: list.data ?? null,
    listFailed: list.isLoadingError,
    listIsPlaceholder: list.isPlaceholderData,
    summaryPending: summary.isPending,
    summaryPublishersCount: summary.data?.publishersCount ?? null,
  });

  const emptyEntry = resolvePublishersEmptyEntry({
    summary: summary.data ?? null,
    summaryFailed: summary.isLoadingError,
  });
  const hasQuery = query.hasActiveFilters || query.hasActiveSearch;
  const chrome = collectionChrome({ baseTotal: summary.data?.publishersCount, hasQuery });
  const showControls = chrome.showTools && (state.kind !== "empty" || hasQuery);
  const showHeaderAction = state.kind !== "empty" || emptyEntry !== "addFirstBook";
  const showInsights = state.kind !== "empty" && hasPublisherInsights(summary.data);
  const onAddBook = () => router.push(BOOK_CREATE_PATH);

  const chips: ActiveFilterChip[] = [];
  if (query.advancedFilters.geography !== PUBLISHERS_QUERY_DEFAULTS.geography) {
    chips.push({
      key: "geography",
      label: t("activeFilters.geography", {
        label: t(`advancedFilters.geographyOptions.${query.advancedFilters.geography}`),
      }),
      onRemove: query.clearGeography,
    });
  }
  if (query.advancedFilters.source !== PUBLISHERS_QUERY_DEFAULTS.source) {
    chips.push({
      key: "source",
      label: t("activeFilters.source", {
        label: t(`advancedFilters.sourceOptions.${query.advancedFilters.source}`),
      }),
      onRemove: query.clearSource,
    });
  }
  for (const filter of PUBLISHERS_BOOLEAN_FILTERS) {
    if (!query.advancedFilters[filter]) continue;
    chips.push({
      key: filter,
      label: t(`advancedFilters.booleans.${filter}`),
      onRemove: () => query.clearBooleanFilter(filter),
    });
  }

  const results: PublisherResults = {
    counts: list.isLoadingError
      ? {}
      : {
          baseTotal: summary.data?.publishersCount,
          filteredTotal: list.data?.totalCount,
          loadedCount: list.data?.items.length,
        },
    status: collectionResultsStatus(list),
  };
  const toolbarAnnouncesLoad =
    showControls && (results.status === "loading" || results.status === "updating");

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    query.clearAll();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    query.clearSearch();
    searchInputRef.current?.focus();
  }

  return (
    <AllPublishersView
      action={
        showHeaderAction ? (
          <Button className="self-start sm:self-auto" onClick={onAddBook}>
            <UiIcon name="plus" size={16} />
            {t("page.addBook")}
          </Button>
        ) : null
      }
      content={
        <>
          <RefetchErrorBanner
            state={
              list.isRefetchError
                ? { isRetrying: list.isRefetching, onRetry: () => void list.refetch() }
                : null
            }
          />
          <PublishersContent
            emptyEntry={emptyEntry}
            hasSidebar={showInsights}
            loadingAnnouncer={toolbarAnnouncesLoad ? "toolbar" : "content"}
            loadMore={{
              hasNextPage: list.hasNextPage && !list.isPlaceholderData,
              isError: list.isFetchNextPageError,
              isFetching: list.isFetchingNextPage,
              onLoadMore: () => void list.fetchNextPage(),
            }}
            onAddBook={onAddBook}
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onOpenBooksWithoutPublisher={() => router.push(buildMissingPublisherBooksHref())}
            onRetry={withRetryFocus(() => void list.refetch())}
            onRetrySummary={withRetryFocus(() => void summary.refetch())}
            retryButtonRef={retryButtonRef}
            state={state}
            view={query.state.view}
          />
        </>
      }
      controls={
        showControls ? (
          <PublisherToolbar
            filterChips={chips}
            focusFallbackRef={resultsHeadingRef}
            onClearAll={clearAll}
            query={query}
            quickCounts={{ data: quickCounts.data, isPending: quickCounts.isPending }}
            results={results}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
          />
        ) : null
      }
      insights={
        showInsights && summary.data !== undefined ? (
          <PublisherInsights summary={summary.data} />
        ) : null
      }
      resultsHeadingRef={resultsHeadingRef}
      summary={
        chrome.showMetrics ? (
          <PublisherSummaryCards
            cards={summaryCards}
            isError={summary.isLoadingError}
            isLoading={summary.isPending}
            mobileAction={
              <PublisherOverviewPanel
                isLoading={summary.isPending}
                showInsights={showInsights}
                summary={summary.data}
                summaryCards={summaryCards}
              />
            }
            onRetry={() => void summary.refetch()}
          />
        ) : null
      }
    />
  );
}
