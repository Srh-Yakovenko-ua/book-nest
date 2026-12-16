"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { SummaryCards } from "@/components/catalog/summary-cards";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { TitleLeaf } from "@/components/title-leaf";
import { BOOK_CREATE_PATH, useLibraryPresence } from "@/features/books";
import { useGenres } from "@/features/genres";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { withPresenceRetry } from "@/lib/collection-presence";
import { collectionResultsStatus } from "@/lib/collection-results";
import { facetOptionsStatus } from "@/lib/filters/facet-options";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import { useDedications } from "../api/use-dedications";
import { useDedicationsQuickCounts } from "../api/use-dedications-quick-counts";
import { useDedicationsSummary } from "../api/use-dedications-summary";
import {
  DEDICATION_CHIP_FILTERS,
  toDedicationsQuickCountsParams,
} from "../model/dedications-query";
import { useDedicationsQuery } from "../model/use-dedications-query";
import { DedicationBookPickerDialog } from "./dedication-book-picker-dialog";
import { DedicationModal } from "./dedication-modal";
import { DedicationsContent } from "./dedications-content";
import { DedicationsOverviewPanel } from "./dedications-overview-panel";
import { DedicationsSidebar } from "./dedications-sidebar";
import { DedicationsToolbar } from "./dedications-toolbar";

const DEDICATIONS_PAGE = {
  addFirstBookHref: BOOK_CREATE_PATH,
  mobileTileCount: 3,
} as const;

export function DedicationsView() {
  const t = useTranslations("dedications");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const router = useRouter();
  const libraryPresence = useLibraryPresence();
  const query = useDedicationsQuery();
  const dedications = useDedications(query.listParams);
  const quickCounts = useDedicationsQuickCounts(toDedicationsQuickCountsParams(query.listParams));
  const summary = useDedicationsSummary();
  const genres = useGenres();
  const resultsRegionRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);

  const [openedBook, setOpenedBook] = useState<Nullable<BookView>>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const books = (dedications.data?.pages ?? []).flatMap((page) => page.items);
  const activeBook =
    openedBook === null ? null : (books.find((book) => book.id === openedBook.id) ?? openedBook);
  const listTotal = dedications.isPlaceholderData
    ? undefined
    : dedications.data?.pages[0]?.totalCount;
  const chrome = collectionChrome({
    baseTotal: summary.data?.totalCount ?? (query.hasActiveFilters ? undefined : listTotal),
    hasQuery: query.hasActiveFilters,
  });
  const showMetrics = !dedications.isLoadingError && chrome.showMetrics;

  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const genreName = (key: string) =>
    genreNameByKey.get(key) ?? (genres.isPending ? tCommon("loading") : tUnavailable("genre"));
  const total = summary.data?.totalCount ?? 0;
  const favorites = summary.data?.favoriteCount ?? 0;
  const finished = summary.data?.finishedCount ?? 0;
  const unfinished = summary.data?.unfinishedCount ?? 0;
  const authorsCount = summary.data?.authorsCount;
  const topGenre = summary.data?.topGenre ?? null;
  const topAuthor = summary.data?.topAuthor ?? null;

  const mobileLabels = (
    key: "favorites" | "fromFinished" | "topAuthor" | "topGenre" | "total",
  ) => ({
    compact: t(`summary.mobile.compact.${key}`),
    detailed: t(`summary.mobile.detailed.${key}`),
  });

  const summaryCards: SummaryCard[] = [
    {
      icon: "quote",
      iconTone: "primary",
      label: t("summary.total"),
      microfact:
        authorsCount === undefined
          ? undefined
          : t("summary.authorsMicrofact", { count: authorsCount }),
      mobileLabels: mobileLabels("total"),
      unit: t("summary.unit", { count: total }),
      value: total,
    },
    {
      icon: "heart",
      iconTone: "favorite",
      label: t("summary.favorites"),
      microfact:
        total > 0
          ? t("summary.favoritesMicrofact", { percent: Math.round((favorites / total) * 100) })
          : undefined,
      mobileLabels: mobileLabels("favorites"),
      unit: t("summary.unit", { count: favorites }),
      value: favorites,
    },
    {
      icon: "check-circle",
      iconTone: "success",
      label: t("summary.fromFinished"),
      microfact:
        unfinished > 0
          ? t("summary.fromUnfinishedMicrofact", { count: unfinished })
          : t("summary.fromUnfinishedMicrofactNone"),
      mobileLabels: mobileLabels("fromFinished"),
      unit: t("summary.unit", { count: finished }),
      value: finished,
    },
    {
      icon: "tag",
      iconTone: "genre",
      label: t("summary.topGenre"),
      microfact:
        topGenre === null ? undefined : t("summary.topGenreMicrofact", { count: topGenre.count }),
      mobileLabels: mobileLabels("topGenre"),
      value:
        topGenre === null
          ? t("summary.empty")
          : (genreNameByKey.get(topGenre.genre) ?? topGenre.genre),
      valueClassName: "text-lg leading-snug line-clamp-2",
    },
    {
      icon: "user",
      iconTone: "info",
      label: t("summary.topAuthor"),
      microfact:
        topAuthor === null
          ? undefined
          : t("summary.topAuthorMicrofact", { count: topAuthor.count }),
      mobileLabels: mobileLabels("topAuthor"),
      value: topAuthor === null ? t("summary.empty") : topAuthor.name,
      valueClassName: "text-lg leading-snug line-clamp-2",
    },
  ];

  const mobileSummaryCards = summaryCards.slice(0, DEDICATIONS_PAGE.mobileTileCount);

  const loadMoreState: InfiniteScrollState = dedications.isFetchNextPageError
    ? "error"
    : dedications.isFetchingNextPage
      ? "loading"
      : dedications.hasNextPage
        ? "idle"
        : "none";

  const onChooseBook = () => setPickerOpen(true);

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    query.clearAll();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    query.setSearch("");
    searchInputRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-[clamp(1.875rem,4vw,2.75rem)] leading-tight font-semibold text-ink">
            {t("title")}
          </h1>
          <TitleLeaf />
        </div>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
          {t("subtitle")}
        </p>
      </header>

      {showMetrics ? (
        <SummaryCards
          cards={summaryCards}
          isLoading={summary.isPending}
          mobileAction={
            <DedicationsOverviewPanel
              isLoading={summary.isPending}
              onChooseBook={onChooseBook}
              summaryCards={summaryCards}
            />
          }
          mobileCards={mobileSummaryCards}
          mobileLayout="compact"
        />
      ) : null}

      {chrome.showTools ? (
        dedications.isPending ? (
          <CollectionToolbarSkeleton
            filters
            quickFilters={DEDICATION_CHIP_FILTERS.length}
            results
            search
            sort
            variant="full"
            view
          />
        ) : (
          <DedicationsToolbar
            genres={{
              keys: summary.data?.availableGenres ?? [],
              name: genreName,
              onRetry: () => void summary.refetch(),
              status: facetOptionsStatus({
                isError: summary.isLoadingError,
                isLoading: summary.isPending,
              }),
            }}
            onClearAll={clearAll}
            query={query}
            quickCounts={{ counts: quickCounts.data, pending: quickCounts.isPending }}
            results={{
              counts: dedications.isLoadingError
                ? {}
                : {
                    baseTotal: summary.data?.totalCount,
                    filteredTotal: dedications.data?.pages[0]?.totalCount,
                    loadedCount: books.length,
                  },
              status: collectionResultsStatus(dedications),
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
              dedications.isRefetchError
                ? {
                    isRetrying: dedications.isRefetching,
                    onRetry: () => void dedications.refetch(),
                  }
                : null
            }
          />
          <DedicationsContent
            books={books}
            hasActiveFilters={query.hasActiveFilters}
            hasFiltersBesidesSearch={query.hasFiltersBesidesSearch}
            isError={dedications.isLoadingError}
            isPending={dedications.isPending}
            isPlaceholderData={dedications.isPlaceholderData}
            libraryPresence={withPresenceRetry({
              presence: libraryPresence,
              wrapRetry: withRetryFocus,
            })}
            onAddFirstBook={() => router.push(DEDICATIONS_PAGE.addFirstBookHref)}
            onChooseBook={onChooseBook}
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onOpenDedication={setOpenedBook}
            onRetry={withRetryFocus(() => void dedications.refetch())}
            retryButtonRef={retryButtonRef}
            view={query.state.view}
          />
          {books.length === 0 || dedications.isLoadingError ? null : (
            <InfiniteScrollFooter
              allShownLabel={t("allShown")}
              className="text-center"
              errorLabel={t("loadMoreError")}
              onLoadMore={() => void dedications.fetchNextPage()}
              state={loadMoreState}
            />
          )}
        </section>
        {showMetrics ? <DedicationsSidebar onChooseBook={onChooseBook} /> : null}
      </div>

      {activeBook === null ? null : (
        <DedicationModal
          book={activeBook}
          onFavoriteChanged={(updated) =>
            setOpenedBook((previous) =>
              previous?.id === updated.id
                ? { ...previous, isFavoriteDedication: updated.isFavoriteDedication }
                : previous,
            )
          }
          onOpenChange={(open) => {
            if (!open) setOpenedBook(null);
          }}
          open
        />
      )}

      <DedicationBookPickerDialog onOpenChange={setPickerOpen} open={pickerOpen} />
    </div>
  );
}
