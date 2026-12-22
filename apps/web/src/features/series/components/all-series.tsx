"use client";

import type { Nullable } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { type ReactNode, useRef, useState } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";

import { useUnreadBookSave } from "@/features/books/api/use-unread-book-save";
import { useGenres } from "@/features/genres";
import { useCreateButtonFocus } from "@/hooks/use-create-button-focus";
import { useRouter } from "@/i18n/navigation";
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

import { seriesWriteKeys } from "../api/series-keys";
import { useSeriesList } from "../api/use-series-list";
import { useSeriesOverview } from "../api/use-series-overview";
import {
  SERIES_LIST_LAYOUT_DEFAULT,
  SERIES_LIST_LAYOUTS,
  type SeriesAttentionReason,
} from "../model/series-derive";
import {
  hasActiveSeriesSearch,
  toSeriesAdvancedFilters,
  toSeriesFilterPatch,
} from "../model/series-query";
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
  const hasUnreadSave = useUnreadBookSave({
    mutationKeys: [seriesWriteKeys.all],
    read: seriesList,
  });
  const { data, fetchNextPage, isPending, refetch } = seriesList;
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

  const overviewData = overview.data;
  const visibleSeries = (data?.pages ?? []).flatMap((page) => page.items);
  const items = visibleSeries;
  const attentionCounts = overviewData?.attentionCounts ?? EMPTY_ATTENTION_COUNTS;
  const almostReadSeries = overviewData?.almostRead ?? [];
  const hasActiveQuery = seriesQuery.hasActiveQuery;
  const listState = resolveContentState({
    base: countEvidence(overviewData?.totalSeries),
    context: tab === "unfinished" ? countEvidence(overviewData?.unfinishedSeries) : undefined,
    criteria: {
      hasFilters: seriesQuery.activeFilterCount > 0,
      hasSearch: hasActiveSeriesSearch(state),
    },
    loadedCount: data === undefined ? undefined : visibleSeries.length,
    pageCount: data?.pages.length,
    request: toContentRequest(seriesList),
  });
  const listFailed = listState.base.kind === "error";
  const summaryOwner = summaryErrorOwner({
    listFailed,
    summaryFailed: overview.isLoadingError,
  });
  const seriesChrome = collectionChrome({
    baseTotal: overviewData?.totalSeries,
    hasQuery: hasActiveQuery,
  });
  const toolbarChrome = collectionChrome({
    baseTotal: overviewData?.totalSeries,
    hasQuery: hasActiveQuery,
    initialError: listFailed,
  });
  const tabBaseTotal =
    tab === "unfinished" ? overviewData?.unfinishedSeries : overviewData?.totalSeries;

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
    const finished = overviewData?.finishedBooksInSeries;
    if (overviewData === undefined || overviewData.booksInSeries === 0 || finished === undefined) {
      return undefined;
    }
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

  const summaryCards: SummaryCard[] =
    overviewData === undefined
      ? []
      : [
          {
            icon: "layers",
            iconTone: "primary",
            label: t("total"),
            microfact: totalBreakdownMicrofact,
            mobileLabels: mobileLabels("total"),
            value: overviewData.totalSeries,
          },
          {
            icon: "check-circle",
            iconTone: "success",
            label: t("fullyRead"),
            microfact: fullyReadPercentMicrofact,
            mobileLabels: mobileLabels("fullyRead"),
            value: overviewData.fullyReadSeries,
          },
          {
            icon: "book",
            iconTone: "info",
            label: t("unfinished"),
            microfact: booksLeftMicrofact,
            mobileLabels: mobileLabels("unfinished"),
            value: overviewData.unfinishedSeries,
          },
          {
            icon: "library",
            iconTone: "primary",
            label: t("booksInSeries"),
            microfact: booksReadOfTotalMicrofact,
            mobileLabels: mobileLabels("booksInSeries"),
            value: overviewData.booksInSeries,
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
    counts: listFailed
      ? {}
      : {
          baseTotal: tabBaseTotal,
          filteredTotal: data?.pages[0]?.totalCount,
          loadedCount: visibleSeries.length,
        },
    hasCriteria: hasActiveQuery,
    status: contentResultsStatus(listState),
  };

  const sidebarVisible = seriesChrome.showTools && summaryOwner === "none";

  return (
    <>
      <AllSeriesView
        createButtonRef={createButtonRef}
        listState={listState}
        onAddBook={() => router.push("/books/new")}
        onClearAll={clearAllFromNoResults}
        onClearSearch={clearSearchFromNoResults}
        onCreateSeries={() => setDialogOpen(true)}
        onLoadMore={() => {
          if (listState.activity.canLoadMore) void fetchNextPage();
        }}
        onOverviewRetry={() => void overview.refetch()}
        onRetry={() => retryFailedQueries([seriesList, overview])}
        onShowAll={() => setTab("all")}
        onTabChange={setTab}
        refetchError={
          listState.activity.refetchFailed
            ? {
                hasUnreadSave,
                isRetrying: listState.activity.update === "refreshing",
                onRetry: () => void refetch(),
              }
            : null
        }
        series={visibleSeries}
        showTabs={seriesChrome.showTools}
        showToolbar={toolbarChrome.showTools}
        sidebar={
          sidebarVisible ? (
            <SeriesSidebar
              activeAttention={attentionFilter}
              almostReadSeries={almostReadSeries}
              attentionCounts={attentionCounts}
              isLoading={overview.isPending}
              onAttentionSelect={setAttentionFilter}
              overview={overviewData}
            />
          ) : null
        }
        summaryCards={
          seriesChrome.showMetrics && summaryOwner !== "collection" ? summaryCards : null
        }
        summaryError={summaryOwner === "summary"}
        summaryLoading={overview.isPending}
        summaryMobileAction={
          <SeriesOverviewPanel
            activeAttention={attentionFilter}
            almostReadSeries={almostReadSeries}
            attentionCounts={attentionCounts}
            isLoading={overview.isPending}
            onAttentionSelect={setAttentionFilter}
            overview={overviewData}
            summaryCards={summaryCards}
          />
        }
        summaryRefetchError={
          overview.isRefetchError
            ? { isRetrying: overview.isFetching, onRetry: () => void overview.refetch() }
            : null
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
        unfinishedCount={overviewData?.unfinishedSeries}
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
