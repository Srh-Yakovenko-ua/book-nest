"use client";

import type { Nullable, SeriesView } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { PageTabsItem } from "@/components/page-tabs";
import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { ContentActivity, ContentBase, ResolvedContentState } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { PageTabs, pageTabsTriggerId } from "@/components/page-tabs";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { SeriesListLayout, SeriesTab } from "../model/series-derive";

import { seriesCatalogArrival } from "../model/series-catalog-arrival";
import { SeriesCard } from "./series-card";
import { SeriesEmptyState } from "./series-empty-state";
import { SeriesRow } from "./series-row";
import { SeriesSummaryCards } from "./series-summary-cards";

const SKELETON_COUNT = 6;
const SERIES_RESULTS_PANEL_ID = "series-results";

type AllSeriesViewProps = {
  createButtonRef: Ref<HTMLButtonElement>;
  listState: ResolvedContentState;
  onAddBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onCreateSeries: () => void;
  onLoadMore: () => void;
  onOverviewRetry: () => void;
  onRetry: () => void;
  onShowAll: () => void;
  onTabChange: (tab: SeriesTab) => void;
  refetchError: Nullable<RefetchErrorState>;
  series: SeriesView[];
  showTabs: boolean;
  showToolbar: boolean;
  sidebar: ReactNode;
  summaryCards: Nullable<SummaryCard[]>;
  summaryError: boolean;
  summaryLoading: boolean;
  summaryMobileAction?: ReactNode;
  summaryRefetchError: Nullable<RefetchErrorState>;
  tab: SeriesTab;
  toolbar: ReactNode;
  unfinishedCount: number | undefined;
  view: SeriesListLayout;
};

type SeriesContentProps = {
  activity: ContentActivity;
  base: ContentBase;
  firstSeriesButtonRef: Ref<HTMLButtonElement>;
  onAddBook: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onCreateSeries: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onShowAll: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  series: SeriesView[];
  view: SeriesListLayout;
};

export function AllSeriesView({
  createButtonRef,
  listState,
  onAddBook,
  onClearAll,
  onClearSearch,
  onCreateSeries,
  onLoadMore,
  onOverviewRetry,
  onRetry,
  onShowAll,
  onTabChange,
  refetchError,
  series,
  showTabs,
  showToolbar,
  sidebar,
  summaryCards,
  summaryError,
  summaryLoading,
  summaryMobileAction,
  summaryRefetchError,
  tab,
  toolbar,
  unfinishedCount,
  view,
}: AllSeriesViewProps) {
  const t = useTranslations("series");
  const { base } = listState;
  const showsFirstSeriesState = base.kind === "empty" && base.reason === "initial";
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);

  useEffect(() => {
    if (seriesCatalogArrival.consumeHeadingFocus()) resultsHeadingRef.current?.focus();
  }, []);

  const tabItems: PageTabsItem[] = [
    { label: t("tabs.all"), value: "all" },
    {
      badge:
        unfinishedCount === undefined ? undefined : (
          <Badge variant="secondary">{unfinishedCount}</Badge>
        ),
      label: t("tabs.unfinished"),
      value: "unfinished",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
                {t("page.title")}
              </h1>
              <TitleLeaf />
            </div>
            <p className="text-sm text-muted-foreground">{t("page.subtitle")}</p>
          </div>
          {showsFirstSeriesState ? null : (
            <Button
              className="self-start sm:self-auto"
              onClick={onCreateSeries}
              ref={createButtonRef}
            >
              <UiIcon name="plus" size={16} />
              {t("page.create")}
            </Button>
          )}
        </div>

        {summaryCards === null ? null : (
          <div className="flex flex-col gap-3">
            <RefetchErrorBanner className="py-1.5" state={summaryRefetchError} />
            <SeriesSummaryCards
              cards={summaryCards}
              isError={summaryError}
              isLoading={summaryLoading}
              mobileAction={summaryMobileAction}
              onRetry={onOverviewRetry}
            />
          </div>
        )}
      </header>

      {showTabs ? (
        <div className="flex flex-col gap-4">
          <PageTabs
            items={tabItems}
            onValueChange={(value) => onTabChange(value === "unfinished" ? "unfinished" : "all")}
            panelId={SERIES_RESULTS_PANEL_ID}
            value={tab}
          />
          {showToolbar ? toolbar : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
          {...(showTabs
            ? {
                "aria-labelledby": pageTabsTriggerId(SERIES_RESULTS_PANEL_ID, tab),
                id: SERIES_RESULTS_PANEL_ID,
                role: "tabpanel",
              }
            : {})}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("page.resultsTitle")}
          </h2>
          <RefetchErrorBanner state={refetchError} />
          <SeriesContent
            activity={listState.activity}
            base={base}
            firstSeriesButtonRef={showsFirstSeriesState ? createButtonRef : null}
            onAddBook={onAddBook}
            onClearAll={onClearAll}
            onClearSearch={onClearSearch}
            onCreateSeries={onCreateSeries}
            onLoadMore={onLoadMore}
            onRetry={withRetryFocus(onRetry)}
            onShowAll={onShowAll}
            retryButtonRef={retryButtonRef}
            series={series}
            view={view}
          />
        </div>
        {sidebar}
      </div>
    </div>
  );
}

function SeriesCardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex gap-3">
        <Skeleton className="aspect-[2/3] w-[110px] shrink-0 rounded-lg" />
        <div className="flex flex-1 flex-col gap-1.5 pt-1">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="mt-0.5 h-5 w-24 rounded-full" />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className="h-3.5 w-10" />
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-3/4" />
      </div>
    </div>
  );
}

function SeriesContent({
  activity,
  base,
  firstSeriesButtonRef,
  onAddBook,
  onClearAll,
  onClearSearch,
  onCreateSeries,
  onLoadMore,
  onRetry,
  onShowAll,
  retryButtonRef,
  series,
  view,
}: SeriesContentProps) {
  const t = useTranslations("series.states");
  const tContent = useTranslations("common.contentState");

  switch (base.kind) {
    case "empty":
      return (
        <SeriesEmptyState
          firstSeriesButtonRef={firstSeriesButtonRef}
          onAddBook={onAddBook}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onCreateSeries={onCreateSeries}
          onShowAll={onShowAll}
          reason={base.reason}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return (
        <div aria-live="assertive" role="alert">
          <EmptyState
            onPrimary={onRetry}
            primaryRef={retryButtonRef}
            state={{
              desc: t("error.description"),
              illu: "error-generic",
              primary: { icon: "refresh", label: t("error.retry") },
              title: t("error.title"),
            }}
          />
        </div>
      );
    case "loading":
      return view === "list" ? <SeriesListSkeleton /> : <SeriesGridSkeleton />;
    case "ready":
      return (
        <>
          <RefreshingRegion
            className={
              view === "list"
                ? "flex flex-col gap-4"
                : "grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
            }
            isRefreshing={activity.update === "updating-criteria"}
          >
            {series.map((item) =>
              view === "list" ? (
                <SeriesRow key={item.id} series={item} />
              ) : (
                <SeriesCard key={item.id} series={item} />
              ),
            )}
          </RefreshingRegion>
          <InfiniteScrollFooter
            autoLoad={false}
            errorFocus="none"
            errorLabel={tContent("loadMoreError")}
            onLoadMore={onLoadMore}
            state={activity.pagination}
          />
        </>
      );
    default:
      return assertNever(base);
  }
}

function SeriesGridSkeleton() {
  return (
    <div aria-busy className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <SeriesCardSkeleton key={index} />
      ))}
    </div>
  );
}

function SeriesListSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <SeriesRowSkeleton key={index} />
      ))}
    </div>
  );
}

function SeriesRowSkeleton() {
  return (
    <div className="flex min-h-[9.5rem] items-stretch gap-3.5 rounded-xl border border-border bg-card p-3 shadow-card">
      <Skeleton className="aspect-[2/3] w-24 shrink-0 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-3 w-2/5" />
        <Skeleton className="mt-0.5 h-5 w-24 rounded-full" />
        <Skeleton className="mt-auto h-1.5 w-full rounded-full" />
      </div>
    </div>
  );
}
