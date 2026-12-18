"use client";

import type { CharacterOverviewView } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { SummaryCard } from "@/components/catalog/summary-cards";

import { SummaryCards } from "@/components/catalog/summary-cards";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";
import { TitleLeaf } from "@/components/title-leaf";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";
import { formatNumber } from "@/lib/format";

import type { CharactersCatalogPage } from "../api/use-characters-catalog";

import { useCharactersCatalog } from "../api/use-characters-catalog";
import { useCharactersOverview } from "../api/use-characters-overview";
import { characterCatalogArrival } from "../model/character-catalog-arrival";
import { countShownCharacters } from "../model/characters-catalog-shown-count";
import { useCatalogSpeciesNames } from "../model/use-catalog-species-names";
import { useCharactersCatalogFilterChips } from "../model/use-characters-catalog-filter-chips";
import { useCharactersCatalogQuery } from "../model/use-characters-catalog-query";
import { CharactersCatalogContent } from "./characters-catalog-content";
import { CharactersCatalogSidebar } from "./characters-catalog-sidebar";
import { CharactersCatalogToolbar } from "./characters-catalog-toolbar";

const SUMMARY_CARD_COUNT = 4;

export function CharactersCatalogView() {
  const t = useTranslations("characters.catalog");
  const query = useCharactersCatalogQuery();
  const { activeAdvancedCount, clearAll, hasActiveFilters, listParams, patchAdvanced, state } =
    query;
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (characterCatalogArrival.consumeHeadingFocus()) headingRef.current?.focus();
  }, []);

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
  const baseTotal = overview.data?.totalCount;
  const listState = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: {
      hasFilters: state.filter !== "all" || activeAdvancedCount > 0,
      hasSearch: state.q.trim() !== "",
    },
    loadedCount: catalog.data === undefined ? undefined : characters.length,
    pageCount: catalog.data?.pages.length,
    request: toContentRequest(catalog),
  });
  const listFailed = listState.base.kind === "error";
  const chrome = collectionChrome({
    baseTotal,
    hasQuery: hasActiveFilters,
    initialError: listFailed,
  });
  const summaryOwner = summaryErrorOwner({ listFailed, summaryFailed: overview.isLoadingError });
  const showSummary = chrome.showMetrics && summaryOwner !== "collection";

  function clearAllCriteria() {
    setSearchResetKey((key) => key + 1);
    clearAll();
  }

  function clearAllFromNoResults() {
    clearAllCriteria();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    query.setSearch("");
    searchInputRef.current?.focus();
  }

  function loadMoreCharacters() {
    if (listState.activity.canLoadMore) void catalog.fetchNextPage();
  }

  function retryCatalog() {
    if (summaryOwner === "collection") {
      retryFailedQueries([catalog, overview]);
      return;
    }
    void catalog.refetch();
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1
              className="rounded-md font-heading text-[clamp(1.875rem,4vw,2.75rem)] leading-tight font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              ref={headingRef}
              tabIndex={-1}
            >
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            {t("subtitle")}
          </p>
        </div>
      </header>

      {showSummary ? (
        <div className="flex flex-col gap-3">
          <RefetchErrorBanner
            className="py-1.5"
            state={
              overview.isRefetchError
                ? { isRetrying: overview.isRefetching, onRetry: () => void overview.refetch() }
                : null
            }
          />
          <SummaryError
            state={overview.isLoadingError ? { onRetry: () => void overview.refetch() } : null}
          >
            <SummaryCards
              cards={summaryCards}
              isLoading={overview.isPending}
              mobileLayout="compact"
              skeletonCount={SUMMARY_CARD_COUNT}
            />
          </SummaryError>
        </div>
      ) : null}

      {chrome.showTools ? (
        <CharactersCatalogToolbar
          filterChips={filterChips}
          onClearAll={clearAllCriteria}
          overview={overview}
          query={query}
          results={{
            counts: listFailed ? {} : catalogResultCounts({ baseTotal, pages }),
            status: contentResultsStatus(listState),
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
              listState.activity.refetchFailed
                ? {
                    isRetrying: listState.activity.update === "refreshing",
                    onRetry: () => void catalog.refetch(),
                  }
                : null
            }
          />
          <CharactersCatalogContent
            characters={characters}
            onClearAll={clearAllFromNoResults}
            onClearSearch={clearSearchFromNoResults}
            onLoadMore={loadMoreCharacters}
            onRetry={retryCatalog}
            state={listState}
            view={state.view}
          />
        </div>

        {chrome.showMetrics ? <CharactersCatalogSidebar /> : null}
      </div>
    </div>
  );
}

function catalogResultCounts({
  baseTotal,
  pages,
}: {
  baseTotal: number | undefined;
  pages: readonly CharactersCatalogPage[];
}): CollectionResultCounts {
  if (pages.length === 0) return { baseTotal };
  const { shown, total } = countShownCharacters(pages);
  return { baseTotal, filteredTotal: total, loadedCount: shown };
}

function useCharactersSummaryCards(overview: CharacterOverviewView | undefined): SummaryCard[] {
  const t = useTranslations("characters.catalog.summary");
  const locale = useLocale();

  if (overview === undefined) return [];

  const { mostFrequent } = overview;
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
      value: formatNumber(overview.totalCount, locale),
    },
    {
      icon: "book",
      label: t("multipleBooks"),
      value: formatNumber(overview.multipleBooksCount, locale),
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
      value: formatNumber(overview.withPersonalImpressionCount, locale),
    },
  ];
}
