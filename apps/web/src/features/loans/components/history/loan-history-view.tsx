"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";

import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { TitleLeaf } from "@/components/title-leaf";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { collectionResultsStatus } from "@/lib/collection-results";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { LoanHistoryCorrectionMode } from "./loan-history-correction-dialog";

import { useLoanHistory } from "../../api/use-loan-history";
import { useLoanHistoryOverview } from "../../api/use-loan-history-overview";
import {
  restoreFocusTo,
  restoreLoanHistoryDetailFocus,
  restoreLoanTriggerFocus,
} from "../../model/loan-focus";
import { LOAN_PAGES } from "../../model/loan-pages";
import { useLoanContactDrawer } from "../../model/use-loan-contact-drawer";
import { useLoanHistoryQuery } from "../../model/use-loan-history-query";
import { LoanContactDrawer } from "../contact/loan-contact-drawer";
import { LoanHistoryCorrectionDialog } from "./loan-history-correction-dialog";
import { LoanHistoryDetailDrawer } from "./loan-history-detail-drawer";
import { LoanHistoryList } from "./loan-history-list";
import { LoanHistoryOverviewPanel, LoanHistorySidebar } from "./loan-history-sidebar";
import { LoanHistorySummaryCards, useLoanHistorySummaryCards } from "./loan-history-summary-cards";
import { LoanHistoryToolbar } from "./loan-history-toolbar";

type LoanHistoryCorrection = {
  loanId: string;
  mode: LoanHistoryCorrectionMode;
  origin: "detail" | "row";
};

export function LoanHistoryView() {
  const t = useTranslations("loans.history");
  const tPage = useTranslations("loans.pages.history");
  const router = useRouter();

  const query = useLoanHistoryQuery();
  const overview = useLoanHistoryOverview(query.overviewParams);
  const list = useLoanHistory(query.listParams);

  const [detailLoanId, setDetailLoanId] = useState<Nullable<string>>(null);
  const [correction, setCorrection] = useState<Nullable<LoanHistoryCorrection>>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const detailActionRef = useRef<Nullable<HTMLElement>>(null);
  const openedDetailRef = useRef<Nullable<string>>(null);
  const contactDrawer = useLoanContactDrawer();
  const resultsRegionRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);

  function openDetails(loanId: string) {
    openedDetailRef.current = loanId;
    setDetailLoanId(loanId);
  }

  function correctFromDetail(mode: LoanHistoryCorrectionMode) {
    if (detailLoanId === null) return;
    const opener = document.activeElement;
    detailActionRef.current = opener instanceof HTMLElement ? opener : null;
    setCorrection({ loanId: detailLoanId, mode, origin: "detail" });
  }

  const loadedPages = list.data?.pages ?? [];
  const items = loadedPages.flatMap((page) => page.items);
  const listTotal = loadedPages[0]?.totalCount;

  const summaryCards = useLoanHistorySummaryCards(overview.data);
  const hasQuery = query.hasActiveFilters || query.hasActiveSearch;
  const baseTotal = hasQuery || list.isPlaceholderData ? undefined : listTotal;
  const chrome = collectionChrome({ baseTotal, hasQuery });
  const showMetrics = chrome.showMetrics && !list.isLoadingError;

  function clearAllCriteria() {
    query.clearFilters();
    setSearchResetKey((key) => key + 1);
  }

  function clearAllAndFocusSearch() {
    clearAllCriteria();
    searchInputRef.current?.focus();
  }

  function clearSearchAndFocus() {
    query.clearSearch();
    setSearchResetKey((key) => key + 1);
    searchInputRef.current?.focus();
  }

  const analytics = {
    isLoading: overview.isPending,
    onPersonOpen: contactDrawer.openContact,
    overview: overview.data,
  };

  const content = (
    <>
      <RefetchErrorBanner
        state={
          list.isRefetchError
            ? { isRetrying: list.isRefetching, onRetry: () => void list.refetch() }
            : null
        }
      />
      <LoanHistoryList
        hasActiveFilters={query.hasActiveFilters}
        hasActiveSearch={query.hasActiveSearch}
        isError={list.isLoadingError}
        isPending={list.isPending}
        isRefreshing={list.isPlaceholderData}
        items={items}
        onClearAll={clearAllAndFocusSearch}
        onClearSearch={clearSearchAndFocus}
        onCorrectDate={(loanId) => setCorrection({ loanId, mode: "date", origin: "row" })}
        onEditNote={(loanId) => setCorrection({ loanId, mode: "note", origin: "row" })}
        onOpenActiveLoans={() => router.push(LOAN_PAGES.borrowed_from_someone.href)}
        onOpenContact={contactDrawer.openContact}
        onOpenDetails={openDetails}
        onRetry={withRetryFocus(() => void list.refetch())}
        retryButtonRef={retryButtonRef}
      />
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
              {tPage("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground md:text-base">
            {tPage("subtitle")}
          </p>
        </div>

        {showMetrics ? (
          <LoanHistorySummaryCards
            cards={summaryCards}
            isError={overview.isLoadingError}
            isLoading={overview.isPending}
            mobileAction={<LoanHistoryOverviewPanel {...analytics} />}
            onRetry={() => void overview.refetch()}
          />
        ) : null}
      </header>

      <div className="flex flex-col gap-6">
        {chrome.showTools ? (
          <LoanHistoryToolbar
            advanced={query.advanced}
            advancedCount={query.advancedCount}
            focusFallbackRef={resultsRegionRef}
            onApplyAdvanced={query.applyAdvanced}
            onClearAll={clearAllCriteria}
            onClearSearch={query.clearSearch}
            onResultChange={query.setResult}
            onSearch={query.setSearch}
            onSortChange={query.setSort}
            result={query.result}
            resultCounts={{ counts: loadedPages[0]?.resultCounts, isPending: list.isPending }}
            results={{
              counts: list.isLoadingError
                ? {}
                : {
                    filteredTotal: listTotal,
                    loadedCount: list.data === undefined ? undefined : items.length,
                  },
              hasCriteria: hasQuery,
              status: collectionResultsStatus({
                isError: list.isError,
                isFetching: list.isFetching,
                isFetchingNextPage: list.isFetchingNextPage,
                isPending: list.isPending,
                isPlaceholderData: list.isPlaceholderData,
              }),
            }}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
            searchValue={query.state.q}
            sort={query.sort}
          />
        ) : null}

        <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
          <section
            aria-label={tPage("listHeading")}
            className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.onTarget)}
            ref={resultsRegionRef}
            tabIndex={-1}
          >
            {content}

            {items.length > 0 ? (
              <InfiniteScrollFooter
                errorLabel={t("loadMoreError")}
                onLoadMore={() => void list.fetchNextPage()}
                state={nextPageState(list)}
              />
            ) : null}
          </section>

          {showMetrics ? <LoanHistorySidebar {...analytics} /> : null}
        </div>
      </div>

      <LoanContactDrawer {...contactDrawer.drawerProps} />

      <LoanHistoryDetailDrawer
        loanId={detailLoanId}
        onCloseAutoFocus={(event) => {
          const openedLoanId = openedDetailRef.current;
          if (openedLoanId === null) return;
          restoreLoanHistoryDetailFocus(event, openedLoanId);
        }}
        onCorrectDate={() => correctFromDetail("date")}
        onEditNote={() => correctFromDetail("note")}
        onOpenChange={(open) => {
          if (!open) setDetailLoanId(null);
        }}
        open={detailLoanId !== null}
      />

      {correction === null ? null : (
        <LoanHistoryCorrectionDialog
          loanId={correction.loanId}
          mode={correction.mode}
          onCloseAutoFocus={(event) => {
            if (correction.origin === "detail") {
              restoreFocusTo(event, detailActionRef.current);
              return;
            }
            restoreLoanTriggerFocus(event, correction.loanId);
          }}
          onOpenChange={(open) => {
            if (!open) setCorrection(null);
          }}
          open
        />
      )}
    </div>
  );
}

function nextPageState({
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
}): InfiniteScrollState {
  if (isFetchNextPageError) return "error";
  if (isFetchingNextPage) return "loading";
  if (hasNextPage) return "idle";
  return "none";
}
