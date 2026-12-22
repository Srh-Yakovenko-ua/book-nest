"use client";

import type { LoanContactView, Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUnreadBookSave } from "@/features/books/api/use-unread-book-save";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import { countEvidence, resolveContentState, toContentRequest } from "@/lib/content-state";
import { linkSavedToast } from "@/lib/recovery-feedback";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";
import { LoanContactsControllerListStatus } from "@/shared/api/generated/model";

import type { LoanContactResolution } from "./create-loan-contact-form";

import { LOAN_WRITES } from "../../api/loan-keys";
import { useLoanContactsList } from "../../api/use-loan-contacts-list";
import { useLoanContactDrawer } from "../../model/use-loan-contact-drawer";
import { useLoanContactsQuery } from "../../model/use-loan-contacts-query";
import { LoansNoResults } from "../loans-no-results";
import { CreateLoanContactDialog } from "./create-loan-contact-dialog";
import { LoanContactDrawer } from "./loan-contact-drawer";
import { LoanContactListRow } from "./loan-contact-list-row";
import { LoanContactsToolbar } from "./loan-contacts-toolbar";

type FirstContactCreate = {
  buttonRef: Ref<HTMLButtonElement>;
  onCreate: () => void;
};

type LoanContactsContentProps = {
  firstContactCreate: Nullable<FirstContactCreate>;
  items: LoanContactView[];
  onClearAll: () => void;
  onClearSearch: () => void;
  onOpenContact: (contactId: string) => void;
  onRetry: () => void;
  onShowArchived: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  state: ResolvedContentState;
};

export function LoanContactsView() {
  const t = useTranslations("loans.contactsPage");
  const query = useLoanContactsQuery();
  const list = useLoanContactsList(query.listParams);
  const hasUnreadSave = useUnreadBookSave({ mutationKeys: [LOAN_WRITES], read: list });
  const contactDrawer = useLoanContactDrawer();
  const [isCreating, setIsCreating] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsRegionRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);
  const { createButtonRef, focusCreateButtonOnClose } = useCreateButtonFocus();

  const loadedPages = list.data?.pages ?? [];
  const items = loadedPages.flatMap((page) => page.items);
  const counts = loadedPages[0]?.counts;
  const currentCounts = list.isPlaceholderData ? undefined : counts;
  const baseTotal = query.hasActiveSearch ? undefined : currentCounts?.all;
  const activeScopeTotal = query.hasActiveSearch ? undefined : currentCounts?.active;
  const listState = resolveContentState({
    base: countEvidence(baseTotal),
    context: query.activeFilterCount === 0 ? countEvidence(activeScopeTotal) : undefined,
    criteria: { hasFilters: query.activeFilterCount > 0, hasSearch: query.hasActiveSearch },
    loadedCount: list.data === undefined ? undefined : items.length,
    pageCount: list.data?.pages.length,
    request: toContentRequest(list),
  });
  const listFailed = listState.base.kind === "error";
  const chrome = collectionChrome({
    baseTotal,
    hasQuery: query.hasActiveQuery,
    initialError: listFailed,
  });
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

  function showArchivedContacts() {
    resultsRegionRef.current?.focus();
    void query.setState({ status: LoanContactsControllerListStatus.archived });
  }

  function loadMoreContacts() {
    if (listState.activity.canLoadMore) void list.fetchNextPage();
  }

  function handleResolved({ contact, kind }: LoanContactResolution) {
    setIsCreating(false);
    if (kind === "existing") {
      contactDrawer.openContact(contact.id);
      return;
    }
    linkSavedToast({
      toastId: toast.success(kind === "created" ? t("create.success") : t("create.restored")),
      write: contact,
    });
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
          counts={counts}
          countsPending={list.isPending}
          focusFallbackRef={resultsRegionRef}
          onClearAll={clearAllCriteria}
          query={query}
          results={{
            counts: listFailed
              ? {}
              : {
                  filteredTotal: loadedPages[0]?.totalCount,
                  loadedCount: list.data === undefined ? undefined : items.length,
                },
            status: contentResultsStatus(listState),
          }}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
        />
      ) : null}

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

      <section
        aria-label={t("listLabel")}
        className={cn("flex flex-col", RETRY_FOCUS_RING.onTarget)}
        ref={resultsRegionRef}
        tabIndex={-1}
      >
        <LoanContactsContent
          firstContactCreate={
            isBaseEmpty ? { buttonRef: createButtonRef, onCreate: () => setIsCreating(true) } : null
          }
          items={items}
          onClearAll={clearAllAndFocusSearch}
          onClearSearch={clearSearchAndFocus}
          onOpenContact={contactDrawer.openContact}
          onRetry={withRetryFocus(() => void list.refetch())}
          onShowArchived={showArchivedContacts}
          retryButtonRef={retryButtonRef}
          state={listState}
        />
      </section>

      {listState.base.kind === "ready" ? (
        <InfiniteScrollFooter
          autoLoad={listState.activity.canLoadMore}
          errorLabel={t("loadMoreError")}
          onLoadMore={loadMoreContacts}
          state={listState.activity.pagination}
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
  firstContactCreate,
  items,
  onClearAll,
  onClearSearch,
  onOpenContact,
  onRetry,
  onShowArchived,
  retryButtonRef,
  state,
}: LoanContactsContentProps) {
  const t = useTranslations("loans.contactsPage.states");

  switch (state.base.kind) {
    case "empty":
      return (
        <LoanContactsEmpty
          firstContactCreate={firstContactCreate}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onShowArchived={onShowArchived}
          reason={state.base.reason}
        />
      );
    case "error":
    case "restricted":
    case "unavailable": {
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
    case "loading":
      return (
        <div aria-busy className="flex flex-col gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton className="h-17 w-full rounded-xl" key={index} />
          ))}
        </div>
      );
    case "ready":
      return (
        <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
          <ul className="flex flex-col gap-3">
            {items.map((contact) => (
              <li key={contact.id}>
                <LoanContactListRow contact={contact} onOpen={() => onOpenContact(contact.id)} />
              </li>
            ))}
          </ul>
        </RefreshingRegion>
      );
    default:
      return assertNever(state.base);
  }
}

function LoanContactsEmpty({
  firstContactCreate,
  onClearAll,
  onClearSearch,
  onShowArchived,
  reason,
}: Pick<
  LoanContactsContentProps,
  "firstContactCreate" | "onClearAll" | "onClearSearch" | "onShowArchived"
> & {
  reason: EmptyReason;
}) {
  const t = useTranslations("loans.contactsPage.states");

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
      return (
        <EmptyState
          onPrimary={onShowArchived}
          state={{
            desc: t("allArchived.description"),
            illu: "empty-contacts",
            primary: { icon: "inbox", label: t("allArchived.cta") },
            title: t("allArchived.title"),
          }}
        />
      );
    case "initial":
    case "neutral":
      return (
        <EmptyState
          onPrimary={firstContactCreate?.onCreate}
          primaryRef={firstContactCreate?.buttonRef}
          state={{
            desc: t("empty.description"),
            illu: "empty-contacts",
            primary:
              firstContactCreate === null ? undefined : { icon: "plus", label: t("empty.cta") },
            title: t("empty.title"),
          }}
        />
      );
    default:
      return assertNever(reason);
  }
}
