"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { topGenreIconSlot } from "@/components/icons";
import { useGenres } from "@/features/genres";
import { Link, useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";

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
import { BOOK_CREATE_PATH } from "../model/book-create-href";
import { toLibraryBook } from "../model/library-book";
import { LIBRARY_SORT_ORDER } from "../model/library-query";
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
import { LibrarySearchInput } from "./library-search-input";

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
  const tFormat = useTranslations("books.format.options");
  const tStatus = useTranslations("books.readingStatus.options");
  const tOwnership = useTranslations("books.ownershipStatus.options");
  const tSortOptions = useTranslations("books.library.sort.options");
  const tAgeCategory = useTranslations("books.classification.ageCategoryLabels");
  const router = useRouter();

  const library = useLibraryQuery(FAVORITES_SCOPE);
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isLoadingError,
    isPending,
    isPlaceholderData,
    isRefetchError,
    isRefetching,
    refetch,
  } = useLibraryBooks(library.listParams);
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
    setState: library.setState,
    state: library.state,
  });

  const pages = data?.pages ?? [];
  const totalCount = pages[0]?.totalCount ?? 0;
  const books: LibraryBook[] = pages
    .flatMap((page) => page.items)
    .map((book) =>
      toLibraryBook(book, {
        ageBadge18Plus: tAgeCategory("18_plus"),
        borrowedFrom: (name) => t("card.borrowedFrom", { name }),
        formatLabel: (value) => tFormat(value),
        genreName: (key) => genreNameByKey.get(key) ?? key,
        lentTo: (name) => t("card.lentTo", { name }),
        ownershipLabel: (value) => tOwnership(value),
        pagesText: (value) => t("meta.pages", { value }),
        progressAriaLabel: (current, total) => t("progress.ariaLabel", { current, total }),
        progressUnit: t("progress.unit"),
        ratingLabel: (value) => t("rating.ariaLabel", { value }),
        seriesPosition: (position, total) => t("card.seriesPosition", { position, total }),
        statusLabel: (value) => tStatus(value),
      }),
    );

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

  const total = summary.data?.total ?? 0;
  const reading = summary.data?.reading ?? 0;
  const finished = summary.data?.finished ?? 0;
  const wantToRead = summary.data?.wantToRead ?? 0;
  const series = summary.data?.series ?? 0;
  const solo = summary.data?.solo ?? 0;
  const averageRating = summary.data?.averageRating ?? null;
  const unrated = summary.data?.unrated ?? 0;
  const readingPercent = total > 0 ? Math.round((reading / total) * 100) : 0;
  const finishedPercent = total > 0 ? Math.round((finished / total) * 100) : 0;

  const bookUnit = (count: number) => t("summary.unitBook", { count });

  const totalMicrofact: ReactNode =
    total === 0 ? (
      <span className="block truncate">{tFav("summary.totalMicrofactEmpty")}</span>
    ) : (
      <span className="block truncate">{tFav("summary.totalMicrofact", { series, solo })}</span>
    );

  const readingMicrofact = ((): ReactNode => {
    if (reading > 0) {
      return (
        <span className="block truncate">
          {tFav("summary.readingMicrofactActive", { percentage: readingPercent })}
        </span>
      );
    }
    if (wantToRead > 0) {
      return (
        <span className="block truncate">
          {tFav("summary.readingMicrofactPlanned", { count: wantToRead })}
        </span>
      );
    }
    return <span className="block truncate">{tFav("summary.readingMicrofactNone")}</span>;
  })();

  const finishedMicrofact: ReactNode =
    finished > 0 ? (
      <span className="block truncate">
        {tFav("summary.finishedMicrofactActive", { percentage: finishedPercent })}
      </span>
    ) : (
      <span className="block truncate">{tFav("summary.finishedMicrofactEmpty")}</span>
    );

  const ratingMicrofact: ReactNode =
    averageRating === null ? (
      <span className="block truncate">{tFav("summary.ratingMicrofactEmpty")}</span>
    ) : (
      <span className="block truncate">{tFav("summary.ratingMicrofact")}</span>
    );

  const topGenreRows = summary.data?.topGenres ?? [];
  const topGenreMaxCount = topGenreRows[0]?.count;
  const tiedTopGenres =
    topGenreMaxCount === undefined
      ? []
      : topGenreRows.filter((genre) => genre.count === topGenreMaxCount).slice(0, 2);
  const tiedTopGenreNames = tiedTopGenres.map(
    (genre) => genreNameByKey.get(genre.genre) ?? genre.genre,
  );
  const topGenreValue =
    tiedTopGenreNames.length === 0 ? tFav("summary.topGenreEmpty") : tiedTopGenreNames.join(", ");
  const topGenreValueClassName = tiedTopGenres.length > 1 ? "text-lg leading-snug" : undefined;
  const topTagRows = summary.data?.topTags ?? [];
  const topTagMaxCount = topTagRows[0]?.count;
  const tiedTopTags =
    topTagMaxCount === undefined
      ? []
      : topTagRows.filter((tag) => tag.count === topTagMaxCount).slice(0, 2);
  const tiedTopTagNames = tiedTopTags.map((tag) => tag.tag);
  const topTagValue =
    tiedTopTagNames.length === 0 ? tFav("summary.topTagEmpty") : tiedTopTagNames.join(", ");
  const topTagValueClassName = tiedTopTags.length > 1 ? "text-lg leading-snug" : undefined;

  const topGenreMicrofact: ReactNode = (() => {
    if (topGenreMaxCount === undefined) {
      return <span className="block truncate">{tFav("summary.topGenreMicrofactEmpty")}</span>;
    }
    if (tiedTopGenres.length > 1) {
      return (
        <span className="block truncate">
          {tFav("summary.topGenreMicrofactTie", { count: topGenreMaxCount })}
        </span>
      );
    }
    return (
      <span className="block truncate">
        {tFav("summary.topGenreMicrofact", { count: topGenreMaxCount })}
      </span>
    );
  })();

  const topTagMicrofact: ReactNode = (() => {
    if (topTagMaxCount === undefined) {
      return <span className="block truncate">{tFav("summary.topTagMicrofactEmpty")}</span>;
    }
    if (tiedTopTags.length > 1) {
      return (
        <span className="block truncate">
          {tFav("summary.topTagMicrofactTie", { count: topTagMaxCount })}
        </span>
      );
    }
    return (
      <span className="block truncate">
        {tFav("summary.topTagMicrofact", { count: topTagMaxCount })}
      </span>
    );
  })();

  const mobileLabels = (
    key: "averageRating" | "finished" | "reading" | "topGenre" | "topTag" | "total",
  ) => ({
    compact: tFav(`summary.mobile.compact.${key}`),
    detailed: tFav(`summary.mobile.detailed.${key}`),
  });

  const summaryCards: SummaryCard[] = [
    {
      icon: "heart",
      iconTone: "favorite",
      label: tFav("summary.total"),
      microfact: totalMicrofact,
      mobileLabels: mobileLabels("total"),
      unit: bookUnit(total),
      value: total,
    },
    {
      icon: "book",
      iconTone: "info",
      label: tFav("summary.reading"),
      microfact: readingMicrofact,
      mobileLabels: mobileLabels("reading"),
      unit: bookUnit(reading),
      value: reading,
    },
    {
      icon: "check-circle",
      iconTone: "success",
      label: tFav("summary.finished"),
      microfact: finishedMicrofact,
      mobileLabels: mobileLabels("finished"),
      unit: bookUnit(finished),
      value: finished,
    },
    {
      icon: "star",
      iconTone: "primary",
      label: tFav("summary.averageRating"),
      microfact: ratingMicrofact,
      mobileLabels: mobileLabels("averageRating"),
      value: formatAverageRating(averageRating, tFav("summary.averageRatingEmpty")),
    },
    {
      icon: "layers",
      iconSlot: topGenreIconSlot(tiedTopGenres.map((genre) => genre.genre)),
      iconTone: "genre",
      label: tFav("summary.topGenre"),
      microfact: topGenreMicrofact,
      mobileLabels: mobileLabels("topGenre"),
      value: topGenreValue,
      valueClassName: topGenreValueClassName,
    },
    {
      icon: "tag",
      iconTone: "tag",
      label: tFav("summary.topTag"),
      microfact: topTagMicrofact,
      mobileLabels: mobileLabels("topTag"),
      value: topTagValue,
      valueClassName: topTagValueClassName,
    },
  ];

  const mobileSummaryCards = summaryCards.slice(0, FAVORITES_MOBILE_TILE_COUNT);
  const favoritesChrome = collectionChrome({
    baseTotal: summary.data?.total,
    hasQuery: library.hasActiveSearch || library.hasActiveFilters,
  });
  const hasLibraryBooks = presence.kind === "ready" && presence.total > 0;

  const sortOptions = LIBRARY_SORT_ORDER.map((value) => ({ label: tSortOptions(value), value }));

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

  const noSearchResultsState: EmptyStateEntry = {
    desc: t("noSearchResults.description"),
    illu: "empty-search",
    primary: { icon: "x", label: t("noSearchResults.clearSearch") },
    title: t("noSearchResults.title"),
  };

  const noFilteredResultsState: EmptyStateEntry = {
    desc: t("noFilteredResults.description"),
    illu: "empty-search",
    primary: { icon: "x", label: t("noFilteredResults.clearFilters") },
    secondary: { icon: "refresh", label: t("noFilteredResults.clearAll") },
    title: t("noFilteredResults.title"),
  };

  return (
    <div className="focus:outline-none" ref={resultsRegionRef} tabIndex={-1}>
      <BooksLibraryView
        actions={actions}
        activeFilters={<ActiveFilters chips={filterChips} onClearAll={library.clearAll} />}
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
        books={books}
        counterLabel={t("counter", { shown: books.length, total: totalCount })}
        coverViewLabel={tCover("viewer.open")}
        emptyState={emptyState}
        emptyStatePrecondition={presence}
        errorState={errorState}
        hasActiveFilters={library.hasActiveFilters}
        hasActiveSearch={library.hasActiveSearch}
        hasNextPage={hasNextPage}
        invalidRange={library.invalidRange}
        isError={isLoadingError}
        isFetchingNextPage={isFetchingNextPage}
        isLoadMoreError={isFetchNextPageError}
        isPending={isPending}
        isRefreshing={isPlaceholderData}
        libraryTotal={total}
        linkComponent={Link}
        loadingLabel={t("loading")}
        loadMoreErrorLabel={t("loadMoreError")}
        noFilteredResultsState={noFilteredResultsState}
        noSearchResultsState={noSearchResultsState}
        onAddBook={() =>
          router.push(
            hasLibraryBooks ? FAVORITES_EMPTY_HREF.openLibrary : FAVORITES_EMPTY_HREF.addFirstBook,
          )
        }
        onClearAll={library.clearAll}
        onClearFilters={library.clearFilters}
        onClearSearch={library.clearSearch}
        onLoadMore={() => void fetchNextPage()}
        onRetry={() => void refetch()}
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
        refetchError={
          isRefetchError ? { isRetrying: isRefetching, onRetry: () => void refetch() } : null
        }
        searchControl={
          <LibrarySearchInput
            onClear={library.clearSearch}
            onSearch={library.setSearch}
            value={library.state.q}
          />
        }
        sidebar={<FavoritesSidebar unrated={unrated} />}
        sort={library.sort}
        sortLabel={t("sort.label")}
        sortOptions={sortOptions}
        subtitle={tFav("subtitle")}
        summaryCards={favoritesChrome.showMetrics ? summaryCards : null}
        summaryError={summary.isLoadingError ? { onRetry: () => void summary.refetch() } : null}
        summaryLoading={summary.isPending}
        summaryMobileAction={
          <FavoritesOverviewPanel
            isLoading={summary.isPending}
            summaryCards={summaryCards}
            unrated={unrated}
          />
        }
        summaryMobileCards={mobileSummaryCards}
        summaryMobileLayout="compact"
        title={tFav("title")}
        view={library.view}
        viewLabels={{ grid: t("view.grid"), label: t("view.label"), list: t("view.list") }}
      />
    </div>
  );
}

function formatAverageRating(value: null | number | undefined, emptyLabel: string): string {
  if (value === null || value === undefined) return emptyLabel;
  return value.toFixed(1);
}
