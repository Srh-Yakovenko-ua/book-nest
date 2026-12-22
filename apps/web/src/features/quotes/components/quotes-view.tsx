"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { withPresenceRetry } from "@/lib/collection-presence";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";
import { facetOptionsStatus } from "@/lib/filters/facet-options";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import { useQuotes } from "../api/use-quotes";
import { useQuotesFacets } from "../api/use-quotes-facets";
import { useQuotesSummary } from "../api/use-quotes-summary";
import { useUnreadQuoteSave } from "../api/use-unread-quote-save";
import { quoteFilterCounts, resolveQuoteFilterOptions } from "../model/quote-options";
import { QUOTES_FILTER_DEFAULT, quotesListIdentity } from "../model/quotes-query";
import { useQuotesFilterChips } from "../model/use-quotes-filter-chips";
import { useQuotesQuery } from "../model/use-quotes-query";
import { QuoteDialog } from "./quote-dialog";
import { QuotesContent } from "./quotes-content";
import { QuotesOverviewPanel } from "./quotes-overview-panel";
import { QuotesSidebar } from "./quotes-sidebar";
import { QuotesSummaryCards, useQuotesSummaryCards } from "./quotes-summary-cards";
import { QuotesToolbar } from "./quotes-toolbar";

const QUOTES_ROUTES = {
  addFirstBook: BOOK_CREATE_PATH,
  books: "/books",
} as const;

export function QuotesView() {
  const t = useTranslations("quotes");
  const tActions = useTranslations("quotes.actions");
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const resultsRegionRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);

  const query = useQuotesQuery();

  const quotes = useQuotes(query.listParams);
  const hasUnreadSave = useUnreadQuoteSave({ read: quotes });
  const summary = useQuotesSummary();
  const facets = useQuotesFacets(query.facetsParams);
  const presence = useLibraryPresence();
  const libraryPresence = withPresenceRetry({ presence, wrapRetry: withRetryFocus });

  const quoteItems = (quotes.data?.pages ?? []).flatMap((page) => page.items);

  const currentFirstPage = quotes.isPlaceholderData ? undefined : quotes.data?.pages[0];
  const baseTotal =
    query.hasActiveFilters || currentFirstPage === undefined
      ? summary.data?.totalCount
      : currentFirstPage.totalCount;
  const listState = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: { hasFilters: query.hasFiltersBesidesSearch, hasSearch: query.hasActiveSearch },
    loadedCount: quotes.data === undefined ? undefined : quoteItems.length,
    pageCount: quotes.data?.pages.length,
    request: toContentRequest(quotes),
  });
  const listFailed = listState.base.kind === "error";
  const chrome = collectionChrome({
    baseTotal,
    hasQuery: query.hasActiveFilters,
    initialError: listFailed,
  });
  const isBaseEmpty = baseTotal === 0;
  const summaryOwner = summaryErrorOwner({ listFailed, summaryFailed: summary.isLoadingError });
  const showSummary = chrome.showMetrics && summaryOwner !== "collection";

  const facetsStatus = facetOptionsStatus(facets);
  const filterChips = useQuotesFilterChips({
    facets: facets.data,
    facetsStatus,
    hiddenSearch: query.hiddenSearch,
    onApplyAdvanced: query.applyAdvanced,
    state: query.state,
  });

  function openCreate() {
    setAddOpen(true);
  }

  function retryQuotes() {
    if (summaryOwner === "collection") {
      retryFailedQueries([quotes, summary]);
      return;
    }
    void quotes.refetch();
  }

  function loadMoreQuotes() {
    if (listState.activity.canLoadMore) void quotes.fetchNextPage();
  }

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    query.clearFilters();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    query.setSearch("");
    searchInputRef.current?.focus();
  }

  const summaryCards = useQuotesSummaryCards(summary.data);
  const overviewPanel = (
    <QuotesOverviewPanel
      isLoading={summary.isPending}
      onAddQuote={openCreate}
      onClearFilters={clearAll}
      onShowBookOnly={query.showBookOnly}
      onShowFavorites={() => query.setFilter("favorites")}
      onShowRecent={() => query.setSort("newest")}
      onShowWithComment={() => query.setFilter("with_comment")}
      summaryCards={summary.isLoadingError ? null : summaryCards}
    />
  );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-heading text-[clamp(1.875rem,4vw,2.75rem)] leading-tight font-semibold text-ink">
                {t("title")}
              </h1>
              <TitleLeaf />
            </div>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
              {t("subtitle")}
            </p>
          </div>
          {isBaseEmpty ? null : (
            <Button className="self-start sm:self-auto" onClick={openCreate}>
              <UiIcon name="plus" size={16} />
              {tActions("add")}
            </Button>
          )}
        </div>
      </header>

      {showSummary ? (
        <QuotesSummaryCards
          cards={summaryCards}
          isError={summary.isLoadingError}
          isLoading={summary.isPending}
          mobileAction={overviewPanel}
          onRetry={() => void summary.refetch()}
          refetchError={
            summary.isRefetchError
              ? { isRetrying: summary.isRefetching, onRetry: () => void summary.refetch() }
              : null
          }
        />
      ) : null}

      {chrome.showTools ? (
        quotes.isPending ? (
          <CollectionToolbarSkeleton
            filters
            quickFilters={resolveQuoteFilterOptions(QUOTES_FILTER_DEFAULT).length}
            results
            search
            sort
            variant="full"
            view
          />
        ) : (
          <QuotesToolbar
            chips={filterChips}
            facets={{
              counts: facets.data === undefined ? undefined : quoteFilterCounts(facets.data),
              current: facets.isSuccess && !facets.isPlaceholderData,
              data: facets.data,
              onRetry: () => void facets.refetch(),
              pending: facets.isPending,
              status: facetsStatus,
            }}
            focusFallbackRef={resultsRegionRef}
            onClearAll={clearAll}
            query={query}
            results={{
              counts: listFailed
                ? {}
                : {
                    baseTotal,
                    filteredTotal: quotes.data?.pages[0]?.totalCount,
                    loadedCount: quotes.data === undefined ? undefined : quoteItems.length,
                  },
              status: contentResultsStatus(listState),
            }}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
          />
        )
      ) : null}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <section
          aria-label={t("listLabel")}
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.onTarget)}
          ref={resultsRegionRef}
          tabIndex={-1}
        >
          <RefetchErrorBanner
            state={
              listState.activity.refetchFailed
                ? {
                    hasUnreadSave,
                    isRetrying: listState.activity.update === "refreshing",
                    onRetry: () => void quotes.refetch(),
                  }
                : null
            }
          />
          <QuotesContent
            firstQuoteCreate={isBaseEmpty ? openCreate : null}
            libraryPresence={libraryPresence}
            listIdentity={quotesListIdentity(query.listParams)}
            loadingAnnouncer={chrome.showTools ? "toolbar" : "content"}
            onAddFirstBook={() => router.push(QUOTES_ROUTES.addFirstBook)}
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onLoadMore={loadMoreQuotes}
            onOpenBooks={() => router.push(QUOTES_ROUTES.books)}
            onRetry={withRetryFocus(retryQuotes)}
            quotes={quoteItems}
            retryButtonRef={retryButtonRef}
            state={listState}
            view={query.state.view}
          />
        </section>

        {chrome.showMetrics ? <QuotesSidebar onShowBookOnly={query.showBookOnly} /> : null}
      </div>

      <QuoteDialog mode="createWithBookPicker" onOpenChange={setAddOpen} open={addOpen} />
    </div>
  );
}
