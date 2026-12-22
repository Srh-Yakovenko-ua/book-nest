"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { TitleLeaf } from "@/components/title-leaf";
import { useUnreadBookSave } from "@/features/books/api/use-unread-book-save";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { LoanHistoryCorrectionMode } from "./loan-history-correction-dialog";

import { LOAN_WRITES } from "../../api/loan-keys";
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
  const hasUnreadSave = useUnreadBookSave({ mutationKeys: [LOAN_WRITES], read: list });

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
  const listState = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: { hasFilters: query.hasActiveFilters, hasSearch: query.hasActiveSearch },
    loadedCount: list.data === undefined ? undefined : items.length,
    pageCount: list.data?.pages.length,
    request: toContentRequest(list),
  });
  const listFailed = listState.base.kind === "error";
  const chrome = collectionChrome({ baseTotal, hasQuery, initialError: listFailed });
  const overviewOwner = summaryErrorOwner({ listFailed, summaryFailed: overview.isLoadingError });
  const showMetrics = chrome.showMetrics && overviewOwner !== "collection";
  const showSidebar = showMetrics && !overview.isLoadingError;

  function retryHistory() {
    if (overviewOwner === "collection") {
      retryFailedQueries([list, overview]);
      return;
    }
    void list.refetch();
  }

  function loadMoreHistory() {
    if (listState.activity.canLoadMore) void list.fetchNextPage();
  }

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
          listState.activity.refetchFailed
            ? {
                hasUnreadSave,
                isRetrying: listState.activity.update === "refreshing",
                onRetry: () => void list.refetch(),
              }
            : null
        }
      />
      <LoanHistoryList
        items={items}
        onClearAll={clearAllAndFocusSearch}
        onClearSearch={clearSearchAndFocus}
        onCorrectDate={(loanId) => setCorrection({ loanId, mode: "date", origin: "row" })}
        onEditNote={(loanId) => setCorrection({ loanId, mode: "note", origin: "row" })}
        onOpenActiveLoans={() => router.push(LOAN_PAGES.borrowed_from_someone.href)}
        onOpenContact={contactDrawer.openContact}
        onOpenDetails={openDetails}
        onRetry={withRetryFocus(retryHistory)}
        retryButtonRef={retryButtonRef}
        state={listState}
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
            refetchError={
              overview.isRefetchError
                ? { isRetrying: overview.isRefetching, onRetry: () => void overview.refetch() }
                : null
            }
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
              counts: listFailed
                ? {}
                : {
                    filteredTotal: listTotal,
                    loadedCount: list.data === undefined ? undefined : items.length,
                  },
              hasCriteria: hasQuery,
              status: contentResultsStatus(listState),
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

            {listState.base.kind === "ready" ? (
              <InfiniteScrollFooter
                autoLoad={listState.activity.canLoadMore}
                errorLabel={t("loadMoreError")}
                onLoadMore={loadMoreHistory}
                state={listState.activity.pagination}
              />
            ) : null}
          </section>

          {showSidebar ? <LoanHistorySidebar {...analytics} /> : null}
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
