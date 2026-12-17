"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { EmptyStateEntry } from "@/lib/empty-states";

import { useGenres } from "@/features/genres";
import { Link, useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";

import type { LibraryActions } from "../model/book-card-actions";
import type { LibraryBook } from "../model/library-book";
import type { LibraryScope } from "../model/library-query";

import {
  useBulkAddTags,
  useBulkAddToList,
  useBulkAddToReadingQueue,
  useBulkDeleteBooks,
  useBulkOwnershipStatus,
  useBulkReadingStatus,
  useBulkSetFavorite,
  useToggleFavorite,
} from "../api/use-book-actions";
import { useBookFacets } from "../api/use-book-facets";
import { useLibraryBooks } from "../api/use-books";
import { useFavoritesSummary } from "../api/use-favorites-summary";
import { useLibraryPresence } from "../api/use-library-presence";
import { useLibraryQuickCounts } from "../api/use-library-quick-counts";
import { useRemoveFromQueue } from "../api/use-reading-queue";
import { useSelectedTagsLookup } from "../api/use-tags-search";
import { useFavoritesSummaryCards } from "../hooks/use-favorites-summary-cards";
import { useLibraryBookLabels } from "../hooks/use-library-book-labels";
import { BOOK_CREATE_PATH } from "../model/book-create-href";
import { toLibraryBook } from "../model/library-book";
import {
  activeQuickFilter,
  quickFilterPatch,
  toLibraryQuickCountsParams,
} from "../model/library-quick-filters";
import { useLibraryFilterChips } from "../model/use-library-filter-chips";
import { useLibraryQuery } from "../model/use-library-query";
import { BooksLibraryView } from "./books-library-view";
import { FavoritesOverviewPanel } from "./favorites-overview-panel";
import { FavoritesSidebar } from "./favorites-sidebar";
import { LibraryAdvancedFilters } from "./library-advanced-filters";
import { LibraryQuickFilters } from "./library-quick-filters";

const FAVORITES_SCOPE: LibraryScope = "favorites";
const FAVORITES_MOBILE_TILE_COUNT = 4;
const FAVORITES_EMPTY_HREF = {
  addFirstBook: BOOK_CREATE_PATH,
  openLibrary: "/books",
} as const;

export function FavoritesView() {
  const t = useTranslations("books.library");
  const tBooks = useTranslations("books");
  const tFav = useTranslations("favorites");
  const tCover = useTranslations("books.cover");
  const router = useRouter();

  const library = useLibraryQuery(FAVORITES_SCOPE);
  const booksQuery = useLibraryBooks(library.listParams);
  const { data, fetchNextPage, refetch } = booksQuery;
  const quickCounts = useLibraryQuickCounts(
    toLibraryQuickCountsParams(library.listParams, FAVORITES_SCOPE),
  );
  const summary = useFavoritesSummary();
  const presence = useLibraryPresence();
  const genres = useGenres();
  const facets = useBookFacets(FAVORITES_SCOPE);
  const selectedTags = useSelectedTagsLookup(library.state.tag);
  const [entityLabels, setEntityLabels] = useState<Record<string, string>>({});
  const resultsRegionRef = useRef<HTMLDivElement>(null);
  const bookLabels = useLibraryBookLabels();

  const toggleFavorite = useToggleFavorite();
  const setFavorite = useBulkSetFavorite();
  const changeReadingStatus = useBulkReadingStatus();
  const changeOwnership = useBulkOwnershipStatus();
  const addToList = useBulkAddToList();
  const addTags = useBulkAddTags();
  const addToQueue = useBulkAddToReadingQueue();
  const removeFromQueue = useRemoveFromQueue();
  const deleteBooks = useBulkDeleteBooks();

  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const authorNameById = new Map(
    (facets.data?.authors ?? []).map((author) => [author.id, author.name]),
  );

  function rememberEntity(id: string, name: string) {
    setEntityLabels((prev) => (prev[id] === name ? prev : { ...prev, [id]: name }));
  }

  function resolveEntityName(id: string): string | undefined {
    return entityLabels[id] ?? selectedTags.tags.get(id)?.name;
  }

  const filterChips = useLibraryFilterChips({
    labelSources: {
      authorName: (id) => authorNameById.get(id),
      genreName: (key) => genreNameByKey.get(key),
      pending: {
        authors: facets.isPending,
        genres: genres.isPending,
        tags: selectedTags.isPending,
      },
      resolveEntityName,
      resolveTag: (id) => selectedTags.tags.get(id),
    },
    scope: FAVORITES_SCOPE,
    setState: library.setState,
    state: library.state,
  });

  const pages = data?.pages ?? [];
  const books: LibraryBook[] = pages
    .flatMap((page) => page.items)
    .map((book) => toLibraryBook(book, bookLabels));

  const visibleBookIdsKey = books.map((book) => book.id).join("\n");
  const previousVisibleBookIdsKey = useRef(visibleBookIdsKey);

  useEffect(() => {
    const previousKey = previousVisibleBookIdsKey.current;
    previousVisibleBookIdsKey.current = visibleBookIdsKey;

    const previousIds = previousKey === "" ? [] : previousKey.split("\n");
    const currentIds = visibleBookIdsKey === "" ? [] : visibleBookIdsKey.split("\n");
    const removedVisibleBook = previousIds.some((id) => !currentIds.includes(id));
    const focusLeftToBody =
      document.activeElement === null || document.activeElement === document.body;
    if (!removedVisibleBook || !focusLeftToBody) return;

    resultsRegionRef.current?.focus({ preventScroll: true });
  }, [visibleBookIdsKey]);

  const summaryCards = useFavoritesSummaryCards({ genreNameByKey, summary: summary.data });
  const mobileSummaryCards = summaryCards.slice(0, FAVORITES_MOBILE_TILE_COUNT);
  const favoritesChrome = collectionChrome({
    baseTotal: summary.data?.total,
    hasQuery: library.hasActiveSearch || library.hasActiveFilters,
  });
  const hasLibraryBooks = presence.kind === "ready" && presence.total > 0;
  const contentState = resolveContentState({
    base: countEvidence(summary.data?.total),
    criteria: { hasFilters: library.hasActiveFilters, hasSearch: library.hasActiveSearch },
    loadedCount: data === undefined ? undefined : books.length,
    pageCount: data?.pages.length,
    request: toContentRequest(booksQuery),
  });
  const summaryOwner = summaryErrorOwner({
    listFailed: booksQuery.isLoadingError,
    summaryFailed: summary.isLoadingError,
  });

  function retryList() {
    void refetch();
  }

  function retryInitialError() {
    if (summaryOwner === "collection") {
      retryFailedQueries([booksQuery, summary]);
      return;
    }
    retryList();
  }

  async function runWithToast<TResult>(
    action: () => Promise<TResult>,
    successMessage: ((result: TResult) => string) | string,
  ) {
    try {
      const result = await action();
      toast.success(typeof successMessage === "string" ? successMessage : successMessage(result));
    } catch (error) {
      toast.error(t("toast.error"));
      throw error;
    }
  }

  async function restoreFavorite(id: string) {
    try {
      await toggleFavorite.mutateAsync({ id, isFavorite: true });
    } catch {
      toast.error(t("toast.error"));
    }
  }

  async function toggleFavoriteWithUndo({ id, isFavorite }: { id: string; isFavorite: boolean }) {
    try {
      await toggleFavorite.mutateAsync({ id, isFavorite });
    } catch {
      toast.error(t("toast.error"));
      return;
    }
    if (isFavorite) return;
    toast(tFav("remove.toast"), {
      action: {
        label: tFav("remove.undo"),
        onClick: () => void restoreFavorite(id),
      },
    });
  }

  const actions: LibraryActions = {
    onAddTags: (input) => runWithToast(() => addTags.mutateAsync(input), t("toast.tagsAdded")),
    onAddToList: (input) =>
      runWithToast(() => addToList.mutateAsync(input), t("toast.addedToList")),
    onAddToQueue: (bookIds) =>
      runWithToast(() => addToQueue.mutateAsync(bookIds), t("toast.queueAdded")),
    onChangeOwnership: (input) =>
      runWithToast(() => changeOwnership.mutateAsync(input), t("toast.ownershipChanged")),
    onChangeReadingStatus: (input) =>
      runWithToast(() => changeReadingStatus.mutateAsync(input), t("toast.readingStatusChanged")),
    onDelete: (bookIds) =>
      runWithToast(
        () => deleteBooks.mutateAsync(bookIds),
        ({ affected }) => t("toast.deleted", { count: affected }),
      ),
    onEdit: (bookId) => router.push(`/books/${bookId}/edit`),
    onRemoveFromQueue: (id) =>
      runWithToast(() => removeFromQueue.mutateAsync(id), t("toast.queueRemoved")),
    onSetFavorite: (input) =>
      runWithToast(
        () => setFavorite.mutateAsync(input),
        input.isFavorite ? t("toast.favoriteAdded") : t("toast.favoriteRemoved"),
      ),
    onToggleFavorite: (input) => void toggleFavoriteWithUndo(input),
  };

  const emptyState: EmptyStateEntry = hasLibraryBooks
    ? {
        desc: tFav("empty.description"),
        illu: "empty-favorites",
        primary: { icon: "book", label: tFav("empty.cta") },
        title: tFav("empty.title"),
      }
    : {
        desc: tFav("empty.noBooks.description"),
        illu: "empty-favorites",
        primary: { icon: "plus", label: tBooks("firstBook.cta") },
        title: tFav("empty.noBooks.title"),
      };

  const errorState: EmptyStateEntry = {
    desc: t("error.description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("error.retry") },
    title: t("error.title"),
  };

  return (
    <div className="focus:outline-none" ref={resultsRegionRef} tabIndex={-1}>
      <BooksLibraryView
        actions={actions}
        advancedFilters={
          <LibraryAdvancedFilters
            onRememberEntity={rememberEntity}
            resolveEntityName={resolveEntityName}
            scope={FAVORITES_SCOPE}
            setState={library.setState}
            state={library.state}
          />
        }
        allShownLabel={t("allShown")}
        baseTotal={summary.data?.total}
        books={books}
        contentState={contentState}
        coverViewLabel={tCover("viewer.open")}
        emptyState={emptyState}
        emptyStatePrecondition={presence}
        errorState={errorState}
        filterChips={filterChips}
        filteredTotal={pages[0]?.totalCount}
        hasActiveFilters={library.hasActiveFilters}
        hasActiveSearch={library.hasActiveSearch}
        invalidRange={library.invalidRange}
        linkComponent={Link}
        loadMoreErrorLabel={t("loadMoreError")}
        onAddBook={() =>
          router.push(
            hasLibraryBooks ? FAVORITES_EMPTY_HREF.openLibrary : FAVORITES_EMPTY_HREF.addFirstBook,
          )
        }
        onClearAll={library.clearAll}
        onClearSearch={library.clearSearch}
        onLoadMore={() => void fetchNextPage()}
        onRetry={retryInitialError}
        onRetryRefetch={retryList}
        onSearch={library.setSearch}
        onSortChange={library.setSort}
        onViewChange={library.setView}
        quickFilters={
          <LibraryQuickFilters
            counts={quickCounts.data}
            countsPending={quickCounts.isLoading}
            onSelect={(key) => void library.setState(quickFilterPatch(key))}
            scope={FAVORITES_SCOPE}
            value={activeQuickFilter(library.state)}
          />
        }
        search={library.state.q}
        sidebar={<FavoritesSidebar unrated={summary.data?.unrated} />}
        sort={library.sort}
        sortDefault={library.sortDefault}
        subtitle={tFav("subtitle")}
        summaryCards={
          favoritesChrome.showMetrics && summaryOwner !== "collection" ? summaryCards : null
        }
        summaryError={summaryOwner === "summary" ? { onRetry: () => void summary.refetch() } : null}
        summaryLoading={summary.isPending}
        summaryMobileAction={
          <FavoritesOverviewPanel
            isLoading={summary.isPending}
            summaryCards={summaryCards}
            unrated={summary.data?.unrated}
          />
        }
        summaryMobileCards={mobileSummaryCards}
        summaryMobileLayout="compact"
        summaryRefetchError={
          summary.isRefetchError
            ? { isRetrying: summary.isRefetching, onRetry: () => void summary.refetch() }
            : null
        }
        title={tFav("title")}
        view={library.view}
      />
    </div>
  );
}
