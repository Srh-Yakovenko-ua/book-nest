"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { BookTabScrollMemory } from "@/hooks/use-book-tab-scroll-anchor";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { toBookSelectOption } from "@/features/books/model/book-select-option";
import { useBookTabScrollAnchor } from "@/hooks/use-book-tab-scroll-anchor";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { collectionResultsStatus } from "@/lib/collection-results";

import { useBookQuotesList } from "../api/use-book-quotes-list";
import { useQuotesFacets } from "../api/use-quotes-facets";
import { bookQuotesListState } from "../model/book-quotes-list-state";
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

const BOOK_QUOTES_HEADING_ID = "book-quotes-heading";

export function BookQuotesTab({ book, scrollMemory }: BookQuotesTabProps) {
  const t = useTranslations("quotes");
  const query = useBookQuotesTabQuery(book.id);
  const quotes = useBookQuotesList(query.listParams);
  const facets = useQuotesFacets(query.facetsParams);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const resultsStartRef = useRef<HTMLElement>(null);
  const headingRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const addButtonRef = useRef<Nullable<HTMLButtonElement>>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);

  const listState = bookQuotesListState({
    hasActiveFilters: query.hasActiveFilters,
    hasActiveSearch: query.hasActiveSearch,
    list: quotes,
  });
  const isEmptyBook = listState.kind === "empty" && listState.reason === "book";
  const hasCriteria = query.hasActiveSearch || query.hasActiveFilters;
  const isInitialLoad = quotes.isPending && !hasCriteria;
  const showTools = !isEmptyBook && !isInitialLoad;
  const loadedCount = (quotes.data?.pages ?? []).flatMap((page) => page.items).length;

  useBookTabScrollAnchor({
    bookId: book.id,
    cardAttribute: "data-quote-id",
    containerRef: resultsStartRef,
    criteriaKey: JSON.stringify(query.listParams),
    isListRendered: listState.kind === "ready",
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

  return (
    <section
      aria-labelledby={BOOK_QUOTES_HEADING_ID}
      className="flex scroll-mt-[calc(var(--shell-header-height)+1rem)] flex-col gap-5"
      ref={resultsStartRef}
    >
      <DetailSectionHeader
        actions={
          showTools ? (
            <Button onClick={() => setCreateOpen(true)} ref={addButtonRef}>
              <UiIcon name="plus" size={16} />
              {t("actions.add")}
            </Button>
          ) : null
        }
        id={BOOK_QUOTES_HEADING_ID}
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

      {showTools ? (
        <BookQuotesToolbar
          facets={facets.data}
          facetsPending={facets.isPending}
          onClearAll={clearAll}
          query={query}
          results={{
            counts: quotes.isLoadingError
              ? {}
              : {
                  filteredTotal: quotes.data?.pages[0]?.totalCount,
                  loadedCount,
                },
            status: collectionResultsStatus(quotes),
          }}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
        />
      ) : null}

      <BookQuotesList
        onAddQuote={() => setCreateOpen(true)}
        onClearAll={clearAllFromEmpty}
        onClearSearch={clearSearchFromEmpty}
        onLoadMore={() => void quotes.fetchNextPage()}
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
