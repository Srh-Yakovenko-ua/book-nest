"use client";

import type { WishlistSummaryView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { SummaryCard } from "@/components/catalog/summary-cards";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { SummaryCards } from "@/components/catalog/summary-cards";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import {
  bookCreateHref,
  useBookFacets,
  useLibraryPresence,
  useSelectedTagsLookup,
} from "@/features/books";
import { useGenres } from "@/features/genres";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { withPresenceRetry } from "@/lib/collection-presence";
import { contentResultsStatus } from "@/lib/collection-results";
import { countEvidence, resolveContentState, toContentRequest } from "@/lib/content-state";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import { useWishlist } from "../api/use-wishlist";
import { useWishlistFacets } from "../api/use-wishlist-facets";
import { deriveWishlistBestOffers } from "../model/books-to-buy-derive";
import { useWishlistFilterChips } from "../model/use-wishlist-filter-chips";
import { useWishlistQuery } from "../model/use-wishlist-query";
import { BooksToBuyContent } from "./books-to-buy-content";
import { BooksToBuyOverviewPanel } from "./books-to-buy-overview-panel";
import { BooksToBuySidebar } from "./books-to-buy-sidebar";
import { BooksToBuyToolbar } from "./books-to-buy-toolbar";

const WISHLIST_SUMMARY_KEYS = [
  "books",
  "missingFromSeries",
  "nextInSeries",
  "waitingLong",
] as const;

type WishlistSummaryKey = (typeof WISHLIST_SUMMARY_KEYS)[number];

export function BooksToBuyView() {
  const t = useTranslations("booksToBuy");
  const tUnit = useTranslations("books.library.summary");
  const router = useRouter();
  const wishlist = useWishlistQuery();
  const wishlistQuery = useWishlist(wishlist.listParams);
  const { data, refetch } = wishlistQuery;
  const facets = useWishlistFacets();
  const libraryPresence = useLibraryPresence();
  const genres = useGenres();
  const bookFacets = useBookFacets("wishlist");
  const selectedTags = useSelectedTagsLookup(wishlist.state.tag);
  const [entityLabels, setEntityLabels] = useState<Record<string, string>>({});
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsRegionRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsRegionRef);

  const allBooks = data?.books ?? [];
  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));
  const authorNameById = new Map(
    (bookFacets.data?.authors ?? []).map((author) => [author.id, author.name]),
  );

  function rememberEntity(id: string, name: string) {
    setEntityLabels((prev) => (prev[id] === name ? prev : { ...prev, [id]: name }));
  }

  function resolveEntityName(id: string): string | undefined {
    return entityLabels[id] ?? selectedTags.tags.get(id)?.name;
  }

  const storeOptions = (facets.data?.stores ?? []).map((store) => ({
    label: store.name,
    value: store.name,
  }));
  const filterChips = useWishlistFilterChips({
    labelSources: {
      authorName: (id) => authorNameById.get(id),
      genreName: (key) => genreNameByKey.get(key),
      pending: {
        authors: bookFacets.isPending,
        genres: genres.isPending,
        tags: selectedTags.isPending,
      },
      resolveEntityName,
      resolveTag: (id) => selectedTags.tags.get(id),
    },
    setState: wishlist.setState,
    state: wishlist.state,
  });

  const onAddBook = () => router.push(bookCreateHref({ ownershipStatus: "want_to_buy" }));
  const hasCriteria = wishlist.hasActiveFilters || wishlist.hasActiveSearch;
  const baseTotal = data?.totalBooksCount;
  const listState = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: { hasFilters: wishlist.hasActiveFilters, hasSearch: wishlist.hasActiveSearch },
    loadedCount: data === undefined ? undefined : data.books.length,
    request: toContentRequest(wishlistQuery),
  });
  const wishlistChrome = collectionChrome({
    baseTotal,
    hasQuery: hasCriteria,
    initialError: listState.base.kind === "error",
  });
  const isInitialLoading = listState.base.kind === "loading" && listState.base.reason === "initial";
  const showOverview = isInitialLoading || (data !== undefined && wishlistChrome.showMetrics);
  const scopedResultIsEmpty =
    (hasCriteria && listState.base.kind === "empty") ||
    (listState.base.kind === "loading" && listState.base.reason === "criteria");
  const showsFirstUseInvitation =
    listState.base.kind === "empty" &&
    listState.base.reason === "initial" &&
    libraryPresence.kind === "ready";
  const resultCounts: CollectionResultCounts =
    data === undefined
      ? {}
      : {
          baseTotal: data.totalBooksCount,
          filteredTotal: hasCriteria ? data.books.length : undefined,
          loadedCount: data.books.length,
        };

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    wishlist.clearAll();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    wishlist.clearSearch();
    searchInputRef.current?.focus();
  }

  const bestOffers = deriveWishlistBestOffers(allBooks);
  const summaryLabels = (key: WishlistSummaryKey) => ({
    label: t(`summary.mobile.detailed.${key}`),
    mobileLabels: {
      compact: t(`summary.mobile.compact.${key}`),
      detailed: t(`summary.mobile.detailed.${key}`),
    },
  });
  const bookUnit = (count: number) => tUnit("unitBook", { count });

  function countCardsOf({ booksCount, counts }: WishlistSummaryView): SummaryCard[] {
    return [
      {
        ...summaryLabels("books"),
        icon: "cart",
        iconTone: "primary",
        microfact: t("summary.microfact.addedLast30Days", { count: counts.addedLast30Days }),
        unit: bookUnit(booksCount),
        value: booksCount,
      },
      {
        ...summaryLabels("missingFromSeries"),
        icon: "book-x",
        iconTone: "info",
        microfact: t("summary.microfact.missingFromSeries", {
          count: counts.missingFromSeries.seriesCount,
        }),
        unit: bookUnit(counts.missingFromSeries.booksCount),
        value: counts.missingFromSeries.booksCount,
      },
      {
        ...summaryLabels("nextInSeries"),
        icon: "layers",
        iconTone: "genre",
        microfact: t("summary.microfact.nextInSeries", {
          count: counts.nextInSeries.seriesCount,
        }),
        unit: bookUnit(counts.nextInSeries.booksCount),
        value: counts.nextInSeries.booksCount,
      },
      {
        ...summaryLabels("waitingLong"),
        icon: "clock",
        iconTone: "ink",
        microfact: t("summary.microfact.overSixMonths"),
        unit: bookUnit(counts.waitingOverSixMonths),
        value: counts.waitingOverSixMonths,
      },
    ];
  }

  const countCards = data === undefined ? [] : countCardsOf(data.summary);
  const overviewPanel = (
    <BooksToBuyOverviewPanel
      bestOffers={scopedResultIsEmpty ? null : bestOffers}
      isLoading={isInitialLoading}
      summaryCards={scopedResultIsEmpty ? null : countCards}
    />
  );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-[clamp(1.875rem,4vw,2.75rem)] leading-tight font-semibold text-ink">
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            {t("subtitle")}
          </p>
        </div>
        {showsFirstUseInvitation ? null : (
          <Button className="self-start sm:self-auto" onClick={onAddBook}>
            <UiIcon name="plus" size={16} />
            {t("addBook")}
          </Button>
        )}
      </header>

      {showOverview && !scopedResultIsEmpty ? (
        <SummaryCards
          cards={countCards}
          isLoading={isInitialLoading}
          mobileAction={overviewPanel}
          mobileLayout="compact"
          skeletonCount={WISHLIST_SUMMARY_KEYS.length}
        />
      ) : null}
      {showOverview && scopedResultIsEmpty ? (
        <div className="sm:hidden">{overviewPanel}</div>
      ) : null}

      <ToolbarSlot
        isLoading={isInitialLoading}
        showTools={wishlistChrome.showTools}
        toolbar={
          <BooksToBuyToolbar
            filterChips={filterChips}
            onClearAll={clearAll}
            onClearSearch={wishlist.clearSearch}
            onRememberEntity={rememberEntity}
            query={wishlist}
            resolveEntityName={resolveEntityName}
            results={{
              counts: resultCounts,
              hasCriteria,
              status: contentResultsStatus(listState),
            }}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
            storeOptions={storeOptions}
          />
        }
      />

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <section
          aria-label={t("listLabel")}
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.onTarget)}
          ref={resultsRegionRef}
          tabIndex={-1}
        >
          <RefetchErrorBanner
            state={
              listState.activity.refetchFailed
                ? {
                    isRetrying: listState.activity.update === "refreshing",
                    onRetry: () => void refetch(),
                  }
                : null
            }
          />
          <BooksToBuyContent
            books={allBooks}
            libraryPresence={withPresenceRetry({
              presence: libraryPresence,
              wrapRetry: withRetryFocus,
            })}
            onAddBook={onAddBook}
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onOpenLibrary={() => router.push("/books")}
            onRetry={withRetryFocus(() => void refetch())}
            retryButtonRef={retryButtonRef}
            state={listState}
            view={wishlist.view}
          />
        </section>
        {showOverview ? (
          <BooksToBuySidebar
            bestOffers={scopedResultIsEmpty ? null : bestOffers}
            isLoading={isInitialLoading}
          />
        ) : null}
      </div>
    </div>
  );
}

function ToolbarSlot({
  isLoading,
  showTools,
  toolbar,
}: {
  isLoading: boolean;
  showTools: boolean;
  toolbar: ReactNode;
}) {
  if (isLoading) {
    return <CollectionToolbarSkeleton filters results search sort variant="full" view />;
  }
  if (!showTools) return null;
  return toolbar;
}
