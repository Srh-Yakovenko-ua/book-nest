"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import { retryFailedQueries, summaryErrorOwner } from "@/lib/content-state";

import { usePublisherQuickCounts } from "../api/use-publisher-quick-counts";
import { type PublishersSummary, usePublisherSummary } from "../api/use-publisher-summary";
import { usePublishersList } from "../api/use-publishers-list";
import { buildMissingPublisherBooksHref } from "../model/missing-publisher-books-href";
import {
  resolvePublishersArchiveState,
  resolvePublishersEmptyEntry,
} from "../model/publisher-archive-state";
import { publisherArrival } from "../model/publisher-arrival";
import {
  PUBLISHERS_BOOLEAN_FILTERS,
  PUBLISHERS_QUERY_DEFAULTS,
  toPublishersQuickCountsParams,
} from "../model/publisher-query";
import { usePublisherQuery } from "../model/use-publisher-query";
import { AllPublishersView } from "./all-publishers-view";
import {
  hasPublisherInsights,
  PublisherInsights,
  PublisherInsightsSkeleton,
} from "./publisher-insights";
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

  useEffect(() => {
    if (publisherArrival.collection.consumeHeadingFocus()) resultsHeadingRef.current?.focus();
  }, []);

  const state = resolvePublishersArchiveState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    list,
    publishersCount: summary.data?.publishersCount,
  });

  const emptyEntry = resolvePublishersEmptyEntry({
    summary: summary.data ?? null,
    summaryFailed: summary.isLoadingError,
  });
  const hasQuery = query.hasActiveFilters || query.hasActiveSearch;
  const listFailed = state.base.kind === "error";
  const isFirstUse = state.base.kind === "empty" && state.base.reason === "initial";
  const firstUseOffersAddBook =
    isFirstUse && (emptyEntry === "addBook" || emptyEntry === "addFirstBook");
  const summaryOwner = summaryErrorOwner({
    listFailed: listFailed || isFirstUse,
    summaryFailed: summary.isLoadingError,
  });
  const chrome = collectionChrome({
    baseTotal: summary.data?.publishersCount,
    hasQuery,
    initialError: listFailed,
  });
  const showControls = chrome.showTools && (!isFirstUse || hasQuery);
  const showInsights = !isFirstUse && hasPublisherInsights(summary.data);
  const insights = isFirstUse
    ? null
    : publisherInsightsSlot({ isPending: summary.isPending, summary: summary.data });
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
    counts: listFailed
      ? {}
      : {
          baseTotal: summary.data?.publishersCount,
          filteredTotal: list.data?.totalCount,
          loadedCount: list.data?.items.length,
        },
    status: contentResultsStatus(state),
  };
  const toolbarAnnouncesLoad =
    showControls &&
    (results.status === "loading" || results.status === "paused" || results.status === "updating");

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
        firstUseOffersAddBook ? null : (
          <Button className="self-start sm:self-auto" onClick={onAddBook}>
            <UiIcon name="plus" size={16} />
            {t("page.addBook")}
          </Button>
        )
      }
      content={
        <>
          <RefetchErrorBanner
            state={
              state.activity.refetchFailed
                ? {
                    isRetrying: state.activity.update === "refreshing",
                    onRetry: () => void list.refetch(),
                  }
                : null
            }
          />
          <PublishersContent
            emptyEntry={emptyEntry}
            hasSidebar={insights !== null}
            loadingAnnouncer={toolbarAnnouncesLoad ? "toolbar" : "content"}
            onAddBook={onAddBook}
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onLoadMore={() => {
              if (state.activity.canLoadMore) void list.fetchNextPage();
            }}
            onOpenBooksWithoutPublisher={() => router.push(buildMissingPublisherBooksHref())}
            onRetry={withRetryFocus(() => retryFailedQueries([list, summary]))}
            onRetrySummary={withRetryFocus(() => void summary.refetch())}
            publishers={list.data?.items ?? []}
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
      insights={insights}
      resultsHeadingRef={resultsHeadingRef}
      summary={
        chrome.showMetrics && summaryOwner !== "collection" ? (
          <div className="flex flex-col gap-3">
            <RefetchErrorBanner
              className="py-1.5"
              state={
                summary.isRefetchError
                  ? { isRetrying: summary.isFetching, onRetry: () => void summary.refetch() }
                  : null
              }
            />
            <PublisherSummaryCards
              cards={summaryCards}
              isError={summaryOwner === "summary"}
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
          </div>
        ) : null
      }
    />
  );
}

function publisherInsightsSlot({
  isPending,
  summary,
}: {
  isPending: boolean;
  summary: PublishersSummary | undefined;
}): ReactNode {
  if (isPending) return <PublisherInsightsSkeleton />;
  if (summary === undefined || !hasPublisherInsights(summary)) return null;
  return <PublisherInsights summary={summary} />;
}
