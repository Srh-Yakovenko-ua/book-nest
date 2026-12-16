"use client";

import type { CharacterOverviewView } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";

import { SummaryCards } from "@/components/catalog/summary-cards";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";
import { TitleLeaf } from "@/components/title-leaf";
import { collectionChrome } from "@/lib/collection-chrome";
import { collectionResultsStatus } from "@/lib/collection-results";
import { formatNumber } from "@/lib/format";

import type { CharactersCatalogPage } from "../api/use-characters-catalog";

import { useCharactersCatalog } from "../api/use-characters-catalog";
import { useCharactersOverview } from "../api/use-characters-overview";
import { countShownCharacters } from "../model/characters-catalog-shown-count";
import { useCatalogSpeciesNames } from "../model/use-catalog-species-names";
import { useCharactersCatalogFilterChips } from "../model/use-characters-catalog-filter-chips";
import { useCharactersCatalogQuery } from "../model/use-characters-catalog-query";
import { CharactersCatalogContent, CharactersCatalogError } from "./characters-catalog-content";
import { CharactersCatalogSidebar } from "./characters-catalog-sidebar";
import { CharactersCatalogToolbar } from "./characters-catalog-toolbar";

export function CharactersCatalogView() {
  const t = useTranslations("characters.catalog");
  const query = useCharactersCatalogQuery();
  const { activeAdvancedCount, clearAll, hasActiveFilters, listParams, patchAdvanced, state } =
    query;
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const overview = useCharactersOverview();
  const catalog = useCharactersCatalog(listParams);
  const pages = catalog.data?.pages ?? [];
  const characters = pages.flatMap((page) => page.items);
  const speciesNames = useCatalogSpeciesNames({ characters, speciesIds: state.speciesId });
  const filterChips = useCharactersCatalogFilterChips({
    onAdvancedChange: patchAdvanced,
    speciesNames,
    state,
  });
  const summaryCards = useCharactersSummaryCards(overview.data);
  const chrome = collectionChrome({
    baseTotal: overview.data?.totalCount,
    hasQuery: hasActiveFilters,
  });
  const hasActiveSearch = state.q.trim() !== "";
  const isSearchOnly = hasActiveSearch && state.filter === "all" && activeAdvancedCount === 0;

  const loadMoreState: InfiniteScrollState = catalog.isFetchNextPageError
    ? "error"
    : catalog.isFetchingNextPage
      ? "loading"
      : catalog.hasNextPage
        ? "idle"
        : "none";

  function clearAllCriteria() {
    setSearchResetKey((key) => key + 1);
    clearAll();
  }

  function clearFromNoResults() {
    if (isSearchOnly) {
      query.setSearch("");
    } else {
      clearAllCriteria();
    }
    searchInputRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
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
      </header>

      {chrome.showMetrics ? (
        <SummaryError
          state={overview.isLoadingError ? { onRetry: () => void overview.refetch() } : null}
        >
          <SummaryCards
            cards={summaryCards}
            isLoading={overview.isPending}
            mobileLayout="compact"
          />
        </SummaryError>
      ) : null}

      {chrome.showTools ? (
        <CharactersCatalogToolbar
          filterChips={filterChips}
          onClearAll={clearAllCriteria}
          overview={overview}
          query={query}
          results={{
            counts: catalogResultCounts({
              baseTotal: overview.data?.totalCount,
              isLoadingError: catalog.isLoadingError,
              pages,
            }),
            status: collectionResultsStatus(catalog),
          }}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
          speciesNames={speciesNames}
        />
      ) : null}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <RefetchErrorBanner
            state={
              catalog.isRefetchError
                ? { isRetrying: catalog.isRefetching, onRetry: () => void catalog.refetch() }
                : null
            }
          />
          {catalog.isLoadingError ? (
            <CharactersCatalogError onRetry={() => void catalog.refetch()} />
          ) : (
            <CharactersCatalogContent
              characters={characters}
              hasActiveFilters={hasActiveFilters}
              isPending={catalog.isPending}
              isRefreshing={catalog.isPlaceholderData}
              loadMoreState={loadMoreState}
              noResultsReset={{
                kind: isSearchOnly ? "search" : "all",
                onReset: clearFromNoResults,
              }}
              onLoadMore={() => void catalog.fetchNextPage()}
              view={state.view}
            />
          )}
        </div>

        {chrome.showMetrics ? <CharactersCatalogSidebar /> : null}
      </div>
    </div>
  );
}

function catalogResultCounts({
  baseTotal,
  isLoadingError,
  pages,
}: {
  baseTotal: number | undefined;
  isLoadingError: boolean;
  pages: readonly CharactersCatalogPage[];
}): CollectionResultCounts {
  if (isLoadingError) return {};
  if (pages.length === 0) return { baseTotal };
  const { shown, total } = countShownCharacters(pages);
  return { baseTotal, filteredTotal: total, loadedCount: shown };
}

function useCharactersSummaryCards(overview?: CharacterOverviewView): SummaryCard[] {
  const t = useTranslations("characters.catalog.summary");
  const locale = useLocale();

  const mostFrequent = overview?.mostFrequent ?? null;
  const leaderValue =
    mostFrequent === null
      ? t("noLeader")
      : mostFrequent.leaderCount > 1
        ? t("sharedLeaders", { count: mostFrequent.leaderCount })
        : (mostFrequent.leaders[0]?.name ?? t("noLeader"));

  return [
    {
      icon: "user",
      label: t("total"),
      value: formatNumber(overview?.totalCount ?? 0, locale),
    },
    {
      icon: "book",
      label: t("multipleBooks"),
      value: formatNumber(overview?.multipleBooksCount ?? 0, locale),
    },
    {
      caption:
        mostFrequent === null
          ? undefined
          : t("appearances", { count: mostFrequent.appearanceCount }),
      icon: "star",
      label: t("mostFrequent"),
      value: leaderValue,
      valueClassName: "text-xl",
    },
    {
      icon: "note",
      label: t("withImpression"),
      value: formatNumber(overview?.withPersonalImpressionCount ?? 0, locale),
    },
  ];
}
