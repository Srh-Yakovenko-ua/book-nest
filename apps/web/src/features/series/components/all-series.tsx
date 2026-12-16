"use client";

import type { Nullable } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { type ReactNode, useRef, useState } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";

import { useGenres } from "@/features/genres";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { collectionResultsStatus } from "@/lib/collection-results";
import { formatNumber } from "@/lib/format";

import { useSeriesList } from "../api/use-series-list";
import { useSeriesOverview } from "../api/use-series-overview";
import {
  SERIES_LIST_LAYOUT_DEFAULT,
  SERIES_LIST_LAYOUTS,
  type SeriesAttentionReason,
} from "../model/series-derive";
import { toSeriesAdvancedFilters, toSeriesFilterPatch } from "../model/series-query";
import { useSeriesFilterChips } from "../model/use-series-filter-chips";
import { useSeriesQuery } from "../model/use-series-query";
import { AllSeriesView } from "./all-series-view";
import { CreateSeriesDialog } from "./create-series-dialog";
import { SeriesOverviewPanel } from "./series-overview-panel";
import { SeriesSidebar } from "./series-sidebar";
import { type SeriesResults, SeriesToolbar } from "./series-toolbar";

const viewParser = parseAsStringLiteral(SERIES_LIST_LAYOUTS).withDefault(
  SERIES_LIST_LAYOUT_DEFAULT,
);

const EMPTY_ATTENTION_COUNTS: Record<SeriesAttentionReason, number> = {
  empty: 0,
  incomplete_data: 0,
  incomplete_set: 0,
  missing_parts: 0,
  next_unavailable: 0,
  unknown_status: 0,
};

export function AllSeries() {
  const t = useTranslations("series.summary");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const locale = useLocale();
  const router = useRouter();

  const seriesQuery = useSeriesQuery();
  const seriesList = useSeriesList(seriesQuery.listParams);
  const {
    data,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isLoadingError,
    isPending,
    isPlaceholderData,
    isRefetchError,
    isRefetching,
    refetch,
  } = seriesList;
  const listFetchError = isFetchNextPageError
    ? { isRetrying: isFetchingNextPage, onRetry: () => void fetchNextPage() }
    : isRefetchError
      ? { isRetrying: isRefetching, onRetry: () => void refetch() }
      : null;
  const overview = useSeriesOverview();
  const genres = useGenres();

  const [view, setView] = useQueryState("view", viewParser);
  const [rememberedAuthorNames, setRememberedAuthorNames] = useState<Map<string, string>>(
    new Map(),
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const { createButtonRef, focusCreateButtonOnClose } = useCreateButtonFocus();

  const { state } = seriesQuery;
  const tab = state.tab;
  const attentionFilter = state.attention;
  const advancedFilters = toSeriesAdvancedFilters(state);

  const setSearch = (value: string) => void seriesQuery.setState({ q: value });
  const setAttentionFilter = (value: "any" | null | SeriesAttentionReason) =>
    void seriesQuery.setState({ attention: value });
  const setTab = (value: (typeof state)["tab"]) => void seriesQuery.setState({ tab: value });

  const visibleSeries = (data?.pages ?? []).flatMap((page) => page.items);
  const items = visibleSeries;
  const totalSeries = overview.data?.totalSeries ?? 0;
  const attentionCounts = overview.data?.attentionCounts ?? EMPTY_ATTENTION_COUNTS;
  const unfinishedCount = overview.data?.unfinishedSeries ?? 0;
  const almostReadSeries = overview.data?.almostRead ?? [];
  const hasAnySeries = totalSeries > 0 || items.length > 0;
  const hasActiveQuery = seriesQuery.hasActiveQuery;
  const seriesChrome = collectionChrome({
    baseTotal: overview.data?.totalSeries,
    hasQuery: hasActiveQuery,
  });
  const tabBaseTotal =
    tab === "unfinished" ? overview.data?.unfinishedSeries : overview.data?.totalSeries;

  const authorNameById = new Map<string, string>();
  for (const series of items) {
    for (const author of series.authors) {
      if (!authorNameById.has(author.id)) authorNameById.set(author.id, author.name);
    }
  }

  const genreNameByKey = new Map((genres.data ?? []).map((genre) => [genre.key, genre.name]));

  function rememberAuthorName(id: string, name: string) {
    setRememberedAuthorNames((prev) => {
      if (prev.get(id) === name) return prev;
      const next = new Map(prev);
      next.set(id, name);
      return next;
    });
  }

  const resolveAuthorName = (id: string) => rememberedAuthorNames.get(id) ?? authorNameById.get(id);
  const authorChipName = (id: string) =>
    resolveAuthorName(id) ?? (isPending ? tCommon("loading") : tUnavailable("author"));
  const genreChipName = (key: string) =>
    genreNameByKey.get(key) ?? (genres.isPending ? tCommon("loading") : tUnavailable("genre"));

  const filterChips = useSeriesFilterChips({
    advancedFilters,
    attention: attentionFilter,
    labelSources: { authorName: authorChipName, genreName: genreChipName },
    setState: seriesQuery.setState,
  });

  const overviewData = overview.data;

  const totalBreakdownMicrofact = ((): ReactNode => {
    if (overviewData === undefined || overviewData.totalSeries === 0) return undefined;
    return (
      <span className="block truncate">
        {t("totalBreakdown", {
          completed: overviewData.statusCounts.completed,
          ongoing: overviewData.statusCounts.ongoing,
        })}
      </span>
    );
  })();

  const fullyReadPercentMicrofact = ((): ReactNode => {
    if (overviewData === undefined || overviewData.totalSeries === 0) return undefined;
    const percent = Math.round((overviewData.fullyReadSeries / overviewData.totalSeries) * 100);
    return <span className="block truncate">{t("fullyReadPercent", { percent })}</span>;
  })();

  const booksLeftMicrofact = ((): ReactNode => {
    const n = overviewData?.booksLeftInUnfinishedSeries;
    if (!n) return undefined;
    return <span className="block truncate">{t("booksLeft", { n })}</span>;
  })();

  const booksReadOfTotalMicrofact = ((): ReactNode => {
    if (overviewData === undefined || overviewData.booksInSeries === 0) return undefined;
    const finished = overviewData.finishedBooksInSeries ?? 0;
    return (
      <span className="block truncate">
        {t("booksReadOfTotal", {
          finished: formatNumber(finished, locale),
          total: formatNumber(overviewData.booksInSeries, locale),
        })}
      </span>
    );
  })();

  const mobileLabels = (key: "booksInSeries" | "fullyRead" | "total" | "unfinished") => ({
    compact: t(`mobile.compact.${key}`),
    detailed: t(`mobile.detailed.${key}`),
  });

  const summaryCards: SummaryCard[] = [
    {
      icon: "layers",
      iconTone: "primary",
      label: t("total"),
      microfact: totalBreakdownMicrofact,
      mobileLabels: mobileLabels("total"),
      value: overview.data?.totalSeries ?? 0,
    },
    {
      icon: "check-circle",
      iconTone: "success",
      label: t("fullyRead"),
      microfact: fullyReadPercentMicrofact,
      mobileLabels: mobileLabels("fullyRead"),
      value: overview.data?.fullyReadSeries ?? 0,
    },
    {
      icon: "book",
      iconTone: "info",
      label: t("unfinished"),
      microfact: booksLeftMicrofact,
      mobileLabels: mobileLabels("unfinished"),
      value: overview.data?.unfinishedSeries ?? 0,
    },
    {
      icon: "library",
      iconTone: "primary",
      label: t("booksInSeries"),
      microfact: booksReadOfTotalMicrofact,
      mobileLabels: mobileLabels("booksInSeries"),
      value: overview.data?.booksInSeries ?? 0,
    },
  ];

  function clearAll() {
    setSearchResetKey((key) => key + 1);
    seriesQuery.clearAll();
  }

  function clearAllFromNoResults() {
    clearAll();
    searchInputRef.current?.focus();
  }

  function clearSearchFromNoResults() {
    setSearch("");
    searchInputRef.current?.focus();
  }

  const seriesResults: SeriesResults = {
    counts: isLoadingError
      ? {}
      : {
          baseTotal: tabBaseTotal,
          filteredTotal: data?.pages[0]?.totalCount,
          loadedCount: visibleSeries.length,
        },
    hasCriteria: hasActiveQuery,
    status: collectionResultsStatus(seriesList),
  };

  return (
    <>
      <AllSeriesView
        createButtonRef={createButtonRef}
        hasActiveFilters={seriesQuery.activeFilterCount > 0}
        hasActiveQuery={hasActiveQuery}
        hasAnySeries={hasAnySeries}
        isError={isLoadingError}
        isPending={isPending}
        isRefreshing={isPlaceholderData}
        onAddBook={() => router.push("/books/new")}
        onClearAll={clearAllFromNoResults}
        onClearSearch={clearSearchFromNoResults}
        onCreateSeries={() => setDialogOpen(true)}
        onOverviewRetry={() => void overview.refetch()}
        onRetry={() => void refetch()}
        onShowAll={() => setTab("all")}
        onTabChange={setTab}
        refetchError={listFetchError}
        series={visibleSeries}
        sidebar={
          <SeriesSidebar
            activeAttention={attentionFilter}
            almostReadSeries={almostReadSeries}
            attentionCounts={attentionCounts}
            attentionLoading={isPending}
            isError={overview.isLoadingError}
            isLoading={overview.isPending}
            onAttentionSelect={setAttentionFilter}
            onRetry={() => void overview.refetch()}
            overview={overview.data}
          />
        }
        summaryCards={seriesChrome.showMetrics ? summaryCards : null}
        summaryError={overview.isLoadingError}
        summaryLoading={overview.isPending}
        summaryMobileAction={
          <SeriesOverviewPanel
            activeAttention={attentionFilter}
            almostReadSeries={almostReadSeries}
            attentionCounts={attentionCounts}
            attentionLoading={isPending}
            isError={overview.isLoadingError}
            isLoading={overview.isPending}
            onAttentionSelect={setAttentionFilter}
            onRetry={() => void overview.refetch()}
            overview={overview.data}
            summaryCards={summaryCards}
          />
        }
        tab={tab}
        toolbar={
          <SeriesToolbar
            advancedFilters={advancedFilters}
            filterChips={filterChips}
            onAdvancedApply={(next) => void seriesQuery.setState(toSeriesFilterPatch(next))}
            onClearAll={clearAll}
            onRememberAuthor={rememberAuthorName}
            onSearchChange={setSearch}
            onSearchClear={() => setSearch("")}
            onSortChange={(value) => void seriesQuery.setState({ sort: value })}
            onViewChange={(value) => void setView(value)}
            resolveAuthorName={resolveAuthorName}
            results={seriesResults}
            search={state.q}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
            sort={state.sort}
            view={view}
          />
        }
        unfinishedCount={unfinishedCount}
        view={view}
      />
      <CreateSeriesDialog
        onCloseAutoFocus={focusCreateButtonOnClose}
        onOpenChange={setDialogOpen}
        open={dialogOpen}
      />
    </>
  );
}
