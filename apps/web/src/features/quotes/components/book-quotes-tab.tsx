"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import type { BookTabScrollMemory } from "@/hooks/use-book-tab-scroll-anchor";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { toBookSelectOption } from "@/features/books/model/book-select-option";
import { useBookTabScrollAnchor } from "@/hooks/use-book-tab-scroll-anchor";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { contentResultsStatus } from "@/lib/collection-results";

import { useBookQuotesList } from "../api/use-book-quotes-list";
import { useQuotesFacets } from "../api/use-quotes-facets";
import { useUnreadQuoteSave } from "../api/use-unread-quote-save";
import { bookQuotesContentState } from "../model/book-quotes-list-state";
import { resolveQuoteFilterOptions } from "../model/quote-options";
import { QUOTES_FILTER_DEFAULT } from "../model/quotes-query";
import { useBookQuotesTabQuery } from "../model/use-book-quotes-tab-query";
import { BookQuotesList } from "./book-quotes-list";
import { BookQuotesToolbar } from "./book-quotes-toolbar";
import { QuoteDialog } from "./quote-dialog";

type BookQuotesTabProps = {
  book: BookView;
  scrollMemory: BookTabScrollMemory;
};

export function BookQuotesTab({ book, scrollMemory }: BookQuotesTabProps) {
  const t = useTranslations("quotes");
  const query = useBookQuotesTabQuery(book.id);
  const quotes = useBookQuotesList(query.listParams);
  const hasUnreadSave = useUnreadQuoteSave({ bookId: book.id, read: quotes });
  const facets = useQuotesFacets(query.facetsParams);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const resultsStartRef = useRef<HTMLElement>(null);
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const headingId = useId();
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);

  const { content, state: listState } = bookQuotesContentState({
    criteria: { hasFilters: query.hasActiveFilters, hasSearch: query.hasActiveSearch },
    list: quotes,
  });
  const { activity, base } = content;
  const hasCriteria = query.hasActiveSearch || query.hasActiveFilters;
  const isEmptyBook = listState.kind === "empty" && listState.reason === "book";
  const isInitialLoad = !hasCriteria && base.kind === "loading" && base.reason === "initial";
  const showCreate = !isEmptyBook && !isInitialLoad;
  const showToolbar = showCreate && (hasCriteria || base.kind !== "error");
  const loadedCount = quotes.data?.pages.reduce((count, page) => count + page.items.length, 0);

  useBookTabScrollAnchor({
    bookId: book.id,
    cardAttribute: "data-quote-id",
    containerRef: resultsStartRef,
    criteriaKey: JSON.stringify(query.listParams),
    isListRendered: base.kind === "ready" && activity.update !== "updating-criteria",
    memory: scrollMemory,
  });

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    query.clearAll();
  }

  function clearAllFromEmpty() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromEmpty() {
    query.clearSearch();
    searchInputRef.current?.focus();
  }

  function loadMoreQuotes() {
    if (activity.canLoadMore) void quotes.fetchNextPage();
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex scroll-mt-[calc(var(--shell-header-height)+1rem)] flex-col gap-5"
      ref={resultsStartRef}
    >
      <DetailSectionHeader
        actions={
          showCreate ? (
            <Button onClick={() => setCreateOpen(true)} size="card">
              <UiIcon name="plus" size={16} />
              {t("actions.add")}
            </Button>
          ) : null
        }
        id={headingId}
        ref={headingRef}
        title={t("bookTab.tab")}
      />

      {isInitialLoad ? (
        <CollectionToolbarSkeleton
          quickFilters={resolveQuoteFilterOptions(QUOTES_FILTER_DEFAULT).length}
          results
          search
          sort
          variant="detail"
        />
      ) : null}

      {showToolbar ? (
        <BookQuotesToolbar
          facets={facets.data}
          facetsPending={facets.isPending}
          onClearAll={clearAll}
          query={query}
          results={{
            counts:
              base.kind === "error"
                ? {}
                : { filteredTotal: quotes.data?.pages[0]?.totalCount, loadedCount },
            status: contentResultsStatus(content),
          }}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
        />
      ) : null}

      <RefetchErrorBanner
        state={
          activity.refetchFailed
            ? {
                hasUnreadSave,
                isRetrying: activity.update === "refreshing",
                onRetry: () => void quotes.refetch(),
              }
            : null
        }
      />

      <BookQuotesList
        onAddQuote={() => setCreateOpen(true)}
        onClearAll={clearAllFromEmpty}
        onClearSearch={clearSearchFromEmpty}
        onLoadMore={loadMoreQuotes}
        onRetry={withRetryFocus(() => void quotes.refetch())}
        retryButtonRef={retryButtonRef}
        state={listState}
      />

      <QuoteDialog
        book={toBookSelectOption(book)}
        mode="create"
        onOpenChange={setCreateOpen}
        open={isCreateOpen}
      />
    </section>
  );
}
