"use client";

import type { LoanListItemView, LoanType, Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { CollectionLoadingAnnouncer } from "@/lib/collection-results";
import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateAction, EmptyStateEntry } from "@/lib/empty-states";
import type {
  LoansControllerListFilter,
  LoansControllerListReminder,
} from "@/shared/api/generated/model";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { useLoanCandidatesPresence } from "@/features/books/api/use-loan-candidates-presence";
import { useUnreadBookSave } from "@/features/books/api/use-unread-book-save";
import { LoanDialog } from "@/features/books/components/loan-dialog";
import { bookCreateHref } from "@/features/books/model/book-create-href";
import { useProfileTimeZone } from "@/features/settings";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";
import { todayIsoDay } from "@/lib/iso-day";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { LoanDirection } from "../model/loan-pages";
import type { LoanAttentionKey, LoansAttention, LoansPeople } from "./loans-sidebar";

import { LOAN_WRITES } from "../api/loan-keys";
import { useLoanContact } from "../api/use-loan-contact";
import { useLoansList } from "../api/use-loans-list";
import { useLoansQuickCounts } from "../api/use-loans-quick-counts";
import { useLoansSummary } from "../api/use-loans-summary";
import { LOAN_PAGES } from "../model/loan-pages";
import { toLoansQuickCountsParams } from "../model/loans-quick-filters";
import { useLoanContactDrawer } from "../model/use-loan-contact-drawer";
import { useLoansQuery } from "../model/use-loans-query";
import { LoanContactDrawer } from "./contact/loan-contact-drawer";
import { EditLoanDialog } from "./edit-loan-dialog";
import { LoanRow } from "./loan-row";
import { LoansNoResults } from "./loans-no-results";
import { LoansOverviewPanel } from "./loans-overview-panel";
import { LoansSidebar } from "./loans-sidebar";
import { LoansListSkeleton } from "./loans-skeleton";
import { LoansSummaryCards, useLoansSummaryCards } from "./loans-summary-cards";
import { LoansToolbar } from "./loans-toolbar";
import { ReturnLoanDialog } from "./return-loan-dialog";

type LoansContentProps = {
  direction: LoanDirection;
  hasOtherTypeLoans: boolean;
  items: LoanListItemView[];
  loadingAnnouncer: CollectionLoadingAnnouncer;
  onAddBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onEdit: (loan: LoanListItemView) => void;
  onOpenContact: (loan: LoanListItemView) => void;
  onOpenLendDialog: () => void;
  onOpenLibrary: Nullable<() => void>;
  onOpenOtherPage: () => void;
  onRetry: () => void;
  onReturn: (loan: LoanListItemView) => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  state: ResolvedContentState;
  today: string;
  withRetryFocus: (onRetry: () => void) => () => void;
};

type LoansEmptyProps = Pick<
  LoansContentProps,
  | "direction"
  | "hasOtherTypeLoans"
  | "onAddBook"
  | "onClearAll"
  | "onClearSearch"
  | "onOpenLendDialog"
  | "onOpenLibrary"
  | "onOpenOtherPage"
  | "retryButtonRef"
  | "withRetryFocus"
> & {
  errorState: EmptyStateEntry;
  reason: EmptyReason;
};

type LoansEmptySecondary = { action: EmptyStateAction; onSelect: () => void };

type LoansTypeEmptyProps = Omit<LoansEmptyProps, "onClearAll" | "onClearSearch" | "reason">;

export function LoansView({ type }: { type: LoanType }) {
  const page = LOAN_PAGES[type];
  const t = useTranslations("loans");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const router = useRouter();
  const query = useLoansQuery(type);
  const summary = useLoansSummary();
  const libraryPresence = useLibraryPresence();
  const list = useLoansList(query.listParams);
  const hasUnreadSave = useUnreadBookSave({ mutationKeys: [LOAN_WRITES], read: list });
  const quickCounts = useLoansQuickCounts(toLoansQuickCountsParams(query.listParams));
  const selectedContact = useLoanContact(query.contactId === "" ? null : query.contactId);
  const contactName =
    selectedContact.data?.name ?? (selectedContact.isError ? tUnavailable("contact") : null);

  const [editTarget, setEditTarget] = useState<LoanListItemView | null>(null);
  const [returnTarget, setReturnTarget] = useState<LoanListItemView | null>(null);
  const [lendDialogOpen, setLendDialogOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const contactDrawer = useLoanContactDrawer();
  const resultsRegionRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);

  const loadedPages = list.data?.pages ?? [];
  const items = loadedPages.flatMap((loadedPage) => loadedPage.items);
  const today = todayIsoDay(useProfileTimeZone());

  const summaryCards = useLoansSummaryCards(summary.data, type);
  const directionSummary = summary.data?.[page.direction];
  const otherDirectionTotal = summary.data?.[LOAN_PAGES[page.otherType].direction].totalCount;

  const hasQuery = query.hasActiveFilters || query.hasActiveSearch;
  const currentFirstPage = list.isPlaceholderData ? undefined : loadedPages[0];
  const baseTotal =
    hasQuery || currentFirstPage === undefined
      ? directionSummary?.totalCount
      : currentFirstPage.totalCount;
  const listState = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: { hasFilters: query.hasActiveFilters, hasSearch: query.hasActiveSearch },
    loadedCount: list.data === undefined ? undefined : items.length,
    pageCount: list.data?.pages.length,
    request: toContentRequest(list),
  });
  const listFailed = listState.base.kind === "error";
  const chrome = collectionChrome({ baseTotal, hasQuery, initialError: listFailed });
  const summaryOwner = summaryErrorOwner({ listFailed, summaryFailed: summary.isLoadingError });
  const showSummary = chrome.showMetrics && summaryOwner !== "collection";
  const showSidebar = showSummary && !summary.isLoadingError;
  const hasLibraryBooks = libraryPresence.kind === "ready" && libraryPresence.total > 0;

  function retryLoans() {
    if (summaryOwner === "collection") {
      retryFailedQueries([list, summary]);
      return;
    }
    void list.refetch();
  }

  function loadMoreLoans() {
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

  const attention: Nullable<LoansAttention> = summary.isLoadingError
    ? null
    : {
        activeKey: activeAttentionKey(query.filter, query.reminder),
        onSelect: (key) => {
          if (key === "without_reminder") {
            query.setReminder("off");
            return;
          }
          query.setFilter(key);
        },
        stats: directionSummary ?? null,
      };

  const people: LoansPeople = {
    activeContactId: query.contactId,
    items: summary.isLoadingError ? [] : (directionSummary?.topPeople ?? []),
    onPersonOpen: contactDrawer.openContact,
    onPersonSelect: (contactId) =>
      query.setContactId(contactId === query.contactId ? "" : contactId),
  };

  const loansContent = (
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
      <LoansContent
        direction={page.direction}
        hasOtherTypeLoans={otherDirectionTotal !== undefined && otherDirectionTotal > 0}
        items={items}
        loadingAnnouncer={chrome.showTools ? "toolbar" : "content"}
        onAddBook={() => router.push(bookCreateHref({ ownershipStatus: type }))}
        onClearAll={clearAllAndFocusSearch}
        onClearSearch={clearSearchAndFocus}
        onEdit={setEditTarget}
        onOpenContact={(loan) => contactDrawer.openContact(loan.loanContactId)}
        onOpenLendDialog={() => setLendDialogOpen(true)}
        onOpenLibrary={hasLibraryBooks ? () => router.push("/books") : null}
        onOpenOtherPage={() => router.push(LOAN_PAGES[page.otherType].href)}
        onRetry={withRetryFocus(retryLoans)}
        onReturn={setReturnTarget}
        retryButtonRef={retryButtonRef}
        state={listState}
        today={today}
        withRetryFocus={withRetryFocus}
      />
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
              {t(`pages.${page.direction}.title`)}
            </h1>
            <TitleLeaf />
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground md:text-base">
            {t(`pages.${page.direction}.subtitle`)}
          </p>
        </div>

        {showSummary ? (
          <LoansSummaryCards
            cards={summaryCards}
            isError={summary.isLoadingError}
            isLoading={summary.isPending}
            mobileAction={
              <LoansOverviewPanel
                attention={attention}
                direction={page.direction}
                isLoading={summary.isPending}
                longHeldLoans={directionSummary?.longHeldLoans ?? []}
                people={people}
                summaryCards={summaryCards}
                upcomingReturns={directionSummary?.upcomingReturns ?? []}
              />
            }
            onRetry={() => void summary.refetch()}
            refetchError={
              summary.isRefetchError
                ? { isRetrying: summary.isRefetching, onRetry: () => void summary.refetch() }
                : null
            }
          />
        ) : null}
      </header>

      <div className="flex flex-col gap-6">
        {chrome.showTools ? (
          <LoansToolbar
            advanced={query.advanced}
            advancedCount={query.advancedCount}
            contactName={contactName}
            direction={page.direction}
            filter={query.filter}
            focusFallbackRef={resultsRegionRef}
            onApplyAdvanced={query.applyAdvanced}
            onClearAll={clearAllCriteria}
            onClearSearch={query.clearSearch}
            onFilterChange={query.setFilter}
            onSearch={query.setSearch}
            onSortChange={query.setSort}
            quickCounts={{ counts: quickCounts.data, isPending: quickCounts.isPending }}
            results={{
              counts: listFailed
                ? {}
                : {
                    baseTotal,
                    filteredTotal: loadedPages[0]?.totalCount,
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
            aria-label={t(`pages.${page.direction}.listHeading`)}
            className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.onTarget)}
            ref={resultsRegionRef}
            tabIndex={-1}
          >
            {loansContent}

            {listState.base.kind === "ready" ? (
              <InfiniteScrollFooter
                autoLoad={listState.activity.canLoadMore}
                errorLabel={t("loadMoreError")}
                onLoadMore={loadMoreLoans}
                state={listState.activity.pagination}
              />
            ) : null}
          </section>

          {showSidebar ? (
            <LoansSidebar
              attention={attention}
              direction={page.direction}
              isLoading={summary.isPending}
              longHeldLoans={directionSummary?.longHeldLoans ?? []}
              people={people}
              upcomingReturns={directionSummary?.upcomingReturns ?? []}
            />
          ) : null}
        </div>
      </div>

      {editTarget ? (
        <EditLoanDialog
          loan={editTarget}
          onOpenChange={(open) => {
            if (!open) setEditTarget(null);
          }}
          open
        />
      ) : null}

      <LoanContactDrawer {...contactDrawer.drawerProps} />

      {page.direction === "lent" ? (
        <LoanDialog
          context={{ kind: "library" }}
          direction="lent"
          onOpenChange={setLendDialogOpen}
          open={lendDialogOpen}
        />
      ) : null}

      {returnTarget ? (
        <ReturnLoanDialog
          loan={returnTarget}
          onOpenChange={(open) => {
            if (!open) setReturnTarget(null);
          }}
          open
        />
      ) : null}
    </div>
  );
}

function activeAttentionKey(
  filter: LoansControllerListFilter,
  reminder: Nullable<LoansControllerListReminder>,
): Nullable<LoanAttentionKey> {
  if (reminder === "off") return "without_reminder";
  if (filter === "overdue" || filter === "no_return_date") return filter;
  return null;
}

function LendBookEmptyState({
  errorState,
  onAddBook,
  onOpenLendDialog,
  onSecondary,
  retryButtonRef,
  state,
  withRetryFocus,
}: Pick<
  LoansContentProps,
  "onAddBook" | "onOpenLendDialog" | "retryButtonRef" | "withRetryFocus"
> & {
  errorState: EmptyStateEntry;
  onSecondary?: () => void;
  state: EmptyStateEntry;
}) {
  const t = useTranslations("loans.states");
  const candidates = useLoanCandidatesPresence("lent");

  if (candidates.kind === "pending") return <LoansLoading loadingAnnouncer="content" />;

  if (candidates.kind === "error") {
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState
          onPrimary={withRetryFocus(candidates.retry)}
          primaryRef={retryButtonRef}
          state={errorState}
        />
      </div>
    );
  }

  return (
    <EmptyState
      onPrimary={candidates.total > 0 ? onOpenLendDialog : onAddBook}
      onSecondary={onSecondary}
      state={{ ...state, primary: { icon: "arrow-up-right", label: t("typeEmpty.lent.cta") } }}
    />
  );
}

function LoansContent({
  direction,
  hasOtherTypeLoans,
  items,
  loadingAnnouncer,
  onAddBook,
  onClearAll,
  onClearSearch,
  onEdit,
  onOpenContact,
  onOpenLendDialog,
  onOpenLibrary,
  onOpenOtherPage,
  onRetry,
  onReturn,
  retryButtonRef,
  state,
  today,
  withRetryFocus,
}: LoansContentProps) {
  const t = useTranslations("loans.states");
  const tLoans = useTranslations("loans");

  const errorState: EmptyStateEntry = {
    desc: t("error.description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("error.retry") },
    title: t("error.title"),
  };

  switch (state.base.kind) {
    case "empty":
      return (
        <LoansEmpty
          direction={direction}
          errorState={errorState}
          hasOtherTypeLoans={hasOtherTypeLoans}
          onAddBook={onAddBook}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onOpenLendDialog={onOpenLendDialog}
          onOpenLibrary={onOpenLibrary}
          onOpenOtherPage={onOpenOtherPage}
          reason={state.base.reason}
          retryButtonRef={retryButtonRef}
          withRetryFocus={withRetryFocus}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return (
        <div aria-live="assertive" role="alert">
          <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
        </div>
      );
    case "loading":
      return <LoansLoading loadingAnnouncer={loadingAnnouncer} />;
    case "ready":
      return (
        <>
          <h2 className="sr-only">{tLoans(`pages.${direction}.listHeading`)}</h2>
          <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
            <ul className="flex flex-col gap-3">
              {items.map((loan) => (
                <li key={loan.id}>
                  <LoanRow
                    loan={loan}
                    onEdit={() => onEdit(loan)}
                    onOpenContact={() => onOpenContact(loan)}
                    onReturn={() => onReturn(loan)}
                    today={today}
                  />
                </li>
              ))}
            </ul>
          </RefreshingRegion>
        </>
      );
    default:
      return assertNever(state.base);
  }
}

function LoansEmpty({
  direction,
  errorState,
  hasOtherTypeLoans,
  onAddBook,
  onClearAll,
  onClearSearch,
  onOpenLendDialog,
  onOpenLibrary,
  onOpenOtherPage,
  reason,
  retryButtonRef,
  withRetryFocus,
}: LoansEmptyProps) {
  const t = useTranslations("loans.states");

  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return (
        <LoansNoResults
          copy={{ description: t("noResults.description"), title: t("noResults.title") }}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          reason={reason}
        />
      );
    case "contextual":
    case "initial":
    case "neutral":
      return (
        <LoansTypeEmpty
          direction={direction}
          errorState={errorState}
          hasOtherTypeLoans={hasOtherTypeLoans}
          onAddBook={onAddBook}
          onOpenLendDialog={onOpenLendDialog}
          onOpenLibrary={onOpenLibrary}
          onOpenOtherPage={onOpenOtherPage}
          retryButtonRef={retryButtonRef}
          withRetryFocus={withRetryFocus}
        />
      );
    default:
      return assertNever(reason);
  }
}

function LoansLoading({ loadingAnnouncer }: { loadingAnnouncer: CollectionLoadingAnnouncer }) {
  const t = useTranslations("loans.states");

  if (loadingAnnouncer === "toolbar") return <LoansListSkeleton />;

  return (
    <>
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <LoansListSkeleton />
    </>
  );
}

function LoansTypeEmpty({
  direction,
  errorState,
  hasOtherTypeLoans,
  onAddBook,
  onOpenLendDialog,
  onOpenLibrary,
  onOpenOtherPage,
  retryButtonRef,
  withRetryFocus,
}: LoansTypeEmptyProps) {
  const t = useTranslations("loans.states");

  const typeEmpty: EmptyStateEntry = {
    desc: t(`typeEmpty.${direction}.description`),
    illu: "empty-borrowed",
    title: t(`typeEmpty.${direction}.title`),
  };

  const librarySecondary: Nullable<LoansEmptySecondary> =
    onOpenLibrary === null
      ? null
      : { action: { icon: "book", label: t("empty.secondary") }, onSelect: onOpenLibrary };
  const emptySecondary: Nullable<LoansEmptySecondary> = hasOtherTypeLoans
    ? {
        action: { icon: "swap", label: t(`typeEmpty.${direction}.openOther`) },
        onSelect: onOpenOtherPage,
      }
    : librarySecondary;

  if (direction === "lent") {
    return (
      <LendBookEmptyState
        errorState={errorState}
        onAddBook={onAddBook}
        onOpenLendDialog={onOpenLendDialog}
        onSecondary={emptySecondary?.onSelect}
        retryButtonRef={retryButtonRef}
        state={{ ...typeEmpty, secondary: emptySecondary?.action }}
        withRetryFocus={withRetryFocus}
      />
    );
  }

  return (
    <EmptyState
      onPrimary={onAddBook}
      onSecondary={emptySecondary?.onSelect}
      state={{
        ...typeEmpty,
        primary: { icon: "plus", label: t("typeEmpty.borrowed.cta") },
        secondary: emptySecondary?.action,
      }}
    />
  );
}
