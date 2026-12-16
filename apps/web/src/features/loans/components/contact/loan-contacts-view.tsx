"use client";

import type { LoanContactCounts, LoanContactView, Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { collectionChrome } from "@/lib/collection-chrome";
import { collectionResultsStatus } from "@/lib/collection-results";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { LoanContactResolution } from "./create-loan-contact-form";

import { useLoanContactsList } from "../../api/use-loan-contacts-list";
import { useLoanContactDrawer } from "../../model/use-loan-contact-drawer";
import { useLoanContactsQuery } from "../../model/use-loan-contacts-query";
import { CreateLoanContactDialog } from "./create-loan-contact-dialog";
import { LoanContactDrawer } from "./loan-contact-drawer";
import { LoanContactListRow } from "./loan-contact-list-row";
import { LoanContactsToolbar } from "./loan-contacts-toolbar";

export function LoanContactsView() {
  const t = useTranslations("loans.contactsPage");
  const query = useLoanContactsQuery();
  const list = useLoanContactsList(query.listParams);
  const contactDrawer = useLoanContactDrawer();
  const [isCreating, setIsCreating] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsRegionRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);
  const { createButtonRef, focusCreateButtonOnClose } = useCreateButtonFocus();

  const loadedPages = list.data?.pages ?? [];
  const items = loadedPages.flatMap((page) => page.items);
  const counts: Nullable<LoanContactCounts> = loadedPages[0]?.counts ?? null;
  const baseTotal = query.hasActiveQuery || list.isPlaceholderData ? undefined : counts?.all;
  const chrome = collectionChrome({ baseTotal, hasQuery: query.hasActiveQuery });
  const isBaseEmpty = baseTotal === 0;

  function clearAllCriteria() {
    query.clearQuery();
    setSearchResetKey((key) => key + 1);
  }

  function clearAllAndFocusSearch() {
    clearAllCriteria();
    searchInputRef.current?.focus();
  }

  function clearSearchAndFocus() {
    query.setSearch("");
    setSearchResetKey((key) => key + 1);
    searchInputRef.current?.focus();
  }

  function handleResolved({ contact, kind }: LoanContactResolution) {
    setIsCreating(false);
    if (kind === "existing") {
      contactDrawer.openContact(contact.id);
      return;
    }
    toast.success(kind === "created" ? t("create.success") : t("create.restored"));
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground md:text-base">{t("subtitle")}</p>
        </div>

        {isBaseEmpty ? null : (
          <Button
            className="shrink-0 max-sm:w-full"
            onClick={() => setIsCreating(true)}
            ref={createButtonRef}
          >
            <UiIcon name="plus" size={18} />
            {t("create.cta")}
          </Button>
        )}
      </header>

      {chrome.showTools ? (
        <LoanContactsToolbar
          counts={counts ?? undefined}
          countsPending={list.isPending}
          onClearAll={clearAllCriteria}
          query={query}
          results={{
            counts: list.isLoadingError
              ? {}
              : {
                  filteredTotal: loadedPages[0]?.totalCount,
                  loadedCount: list.data === undefined ? undefined : items.length,
                },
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
        />
      ) : null}

      <RefetchErrorBanner
        state={
          list.isRefetchError
            ? { isRetrying: list.isRefetching, onRetry: () => void list.refetch() }
            : null
        }
      />

      <section
        aria-label={t("listLabel")}
        className={cn("flex flex-col", RETRY_FOCUS_RING.onTarget)}
        ref={resultsRegionRef}
        tabIndex={-1}
      >
        <LoanContactsContent
          firstContactButtonRef={isBaseEmpty ? createButtonRef : null}
          hasActiveFilters={query.activeFilterCount > 0}
          hasActiveQuery={query.hasActiveQuery}
          isError={list.isLoadingError}
          isPending={list.isPending}
          isRefreshing={list.isPlaceholderData}
          items={items}
          onClearAll={clearAllAndFocusSearch}
          onClearSearch={clearSearchAndFocus}
          onCreate={() => setIsCreating(true)}
          onOpenContact={contactDrawer.openContact}
          onRetry={withRetryFocus(() => void list.refetch())}
          retryButtonRef={retryButtonRef}
        />
      </section>

      {items.length > 0 ? (
        <InfiniteScrollFooter
          errorLabel={t("loadMoreError")}
          onLoadMore={() => void list.fetchNextPage()}
          state={nextPageState(list)}
        />
      ) : null}

      <CreateLoanContactDialog
        conflictAction="open"
        onCloseAutoFocus={focusCreateButtonOnClose}
        onOpenChange={setIsCreating}
        onResolved={handleResolved}
        open={isCreating}
      />

      <LoanContactDrawer {...contactDrawer.drawerProps} />
    </div>
  );
}

function LoanContactsContent({
  firstContactButtonRef,
  hasActiveFilters,
  hasActiveQuery,
  isError,
  isPending,
  isRefreshing,
  items,
  onClearAll,
  onClearSearch,
  onCreate,
  onOpenContact,
  onRetry,
  retryButtonRef,
}: {
  firstContactButtonRef: Ref<HTMLButtonElement>;
  hasActiveFilters: boolean;
  hasActiveQuery: boolean;
  isError: boolean;
  isPending: boolean;
  isRefreshing: boolean;
  items: LoanContactView[];
  onClearAll: () => void;
  onClearSearch: () => void;
  onCreate: () => void;
  onOpenContact: (contactId: string) => void;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("loans.contactsPage.states");
  const tCommon = useTranslations("common");

  if (isError) {
    const errorState: EmptyStateEntry = {
      desc: t("error.description"),
      illu: "error-generic",
      primary: { icon: "refresh", label: t("error.retry") },
      title: t("error.title"),
    };
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
      </div>
    );
  }

  if (isPending) {
    return (
      <>
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton className="h-[4.25rem] w-full rounded-xl" key={index} />
          ))}
        </div>
      </>
    );
  }

  if (items.length === 0) {
    if (hasActiveQuery) {
      const noResults: EmptyStateEntry = {
        desc: t("noResults.description"),
        illu: "empty-search",
        primary: {
          icon: "x",
          label: hasActiveFilters
            ? tCommon("filters.clearAll")
            : tCommon("collection.search.clear"),
        },
        title: t("noResults.title"),
      };
      return (
        <RefreshingRegion isRefreshing={isRefreshing}>
          <EmptyState onPrimary={hasActiveFilters ? onClearAll : onClearSearch} state={noResults} />
        </RefreshingRegion>
      );
    }

    return (
      <EmptyState
        onPrimary={onCreate}
        primaryRef={firstContactButtonRef}
        state={{
          desc: t("empty.description"),
          illu: "empty-contacts",
          primary: { icon: "plus", label: t("empty.cta") },
          title: t("empty.title"),
        }}
      />
    );
  }

  return (
    <RefreshingRegion isRefreshing={isRefreshing}>
      <ul className="flex flex-col gap-3">
        {items.map((contact) => (
          <li key={contact.id}>
            <LoanContactListRow contact={contact} onOpen={() => onOpenContact(contact.id)} />
          </li>
        ))}
      </ul>
    </RefreshingRegion>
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
