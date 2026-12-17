"use client";

import type { BookOrderStatisticsView, Currency, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { resolveStatisticsDisplayCurrency } from "@app/shared";
import { useLocale, useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";

import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Skeleton } from "@/components/ui/skeleton";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { StatisticsDrilldownContext } from "../model/statistics-drilldown";
import type { DynamicsMetric } from "../model/statistics-dynamics";
import type { StatisticsCompletedOrders, StatisticsUndatedOrders } from "../model/statistics-empty";
import type { DeliveryStatisticsQueryState } from "../model/statistics-params";
import type { StatisticsScopeState } from "../model/statistics-scope-state";
import type { StoreMetric } from "../model/statistics-stores";
import type { UseStatisticsParamsResult } from "../model/use-statistics-params";

import { useActiveMoneyAge } from "../api/use-active-money-age";
import { useBookBudgets } from "../api/use-book-budgets";
import { useHistorySummary } from "../api/use-history-summary";
import { useStatistics } from "../api/use-statistics";
import { useStatisticsUndatedOrders } from "../api/use-statistics-undated-orders";
import { useStoreHighlight } from "../hooks/use-store-highlight";
import { statisticsCurrencies } from "../model/statistics-currency";
import { statisticsEmptyKind, toStatisticsCompletedOrders } from "../model/statistics-empty";
import { formatPeriodRange } from "../model/statistics-format";
import { toStatisticsScopeState } from "../model/statistics-scope-state";
import { STORE_METRICS } from "../model/statistics-stores";
import { hasAnyOrders } from "../model/statistics-view-model";
import { useStatisticsParams } from "../model/use-statistics-params";
import { StatisticsActiveAge } from "./statistics/statistics-active-age";
import { StatisticsBudget } from "./statistics/statistics-budget";
import { StatisticsCosts } from "./statistics/statistics-costs";
import {
  StatisticsCurrencyBadge,
  StatisticsDisplayCurrency,
} from "./statistics/statistics-display-currency";
import { StatisticsKpi } from "./statistics/statistics-kpi";
import { StatisticsLifecycle } from "./statistics/statistics-lifecycle";
import { StatisticsPulse } from "./statistics/statistics-pulse";
import { StatisticsRecords } from "./statistics/statistics-records";
import { StatisticsMetricTabs, StatisticsSection } from "./statistics/statistics-section";
import {
  StatisticsError,
  StatisticsNoOrdersEmpty,
  StatisticsPeriodEmpty,
  StatisticsRefreshingNote,
  StatisticsSectionState,
  StatisticsSkeleton,
  StatisticsTruncationNotice,
} from "./statistics/statistics-states";
import { StatisticsStores } from "./statistics/statistics-stores";
import { StatisticsToolbar } from "./statistics/statistics-toolbar";
import { StatisticsTopOrders } from "./statistics/statistics-top-orders";

const StatisticsDynamics = dynamic(
  () => import("./statistics/statistics-dynamics").then((m) => m.StatisticsDynamics),
  { loading: () => <Skeleton className="h-[29rem] w-full rounded-xl" />, ssr: false },
);

const StatisticsStoreMap = dynamic(
  () => import("./statistics/statistics-store-map").then((m) => m.StatisticsStoreMap),
  { loading: () => <Skeleton className="h-[24rem] w-full rounded-xl" />, ssr: false },
);

const StatisticsCalendar = dynamic(
  () => import("./statistics/statistics-calendar").then((m) => m.StatisticsCalendar),
  { loading: () => <Skeleton className="h-64 w-full rounded-xl" />, ssr: false },
);

type StatisticsBodyProps = {
  activeAgeCard: ReactNode;
  budgetCard: ReactNode;
  comparisonLabel: Nullable<string>;
  completedOrders: StatisticsCompletedOrders;
  currentLabel: Nullable<string>;
  displayCurrency: Nullable<Currency>;
  drilldown: StatisticsDrilldownContext;
  metric: DynamicsMetric;
  noOrdersEmpty: ReactNode;
  onMetricChange: (metric: DynamicsMetric) => void;
  onRetry: () => void;
  onRetryEmptyEvidence: () => void;
  onShowAllTime: () => void;
  params: UseStatisticsParamsResult;
  period: StatisticsScopeState<BookOrderStatisticsView>;
  retryButtonRef: Ref<HTMLButtonElement>;
  undatedOrders: StatisticsUndatedOrders;
};

export function DeliveryStatistics() {
  const t = useTranslations("delivery.statistics");
  const locale = useLocale();
  const params = useStatisticsParams();
  const [metric, setMetric] = useState<DynamicsMetric>("spend");
  const statisticsBodyRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(statisticsBodyRef);

  const statistics = useStatistics(params.queryParams);
  const period = toStatisticsScopeState({ hasContent: hasAnyOrders, query: statistics });
  const view = period.data;
  const comparisonPeriod = view?.meta.comparisonPeriod ?? null;
  const undatedOrders = useStatisticsUndatedOrders({
    enabled: view !== undefined && !hasAnyOrders(view) && !params.hasActiveFilters,
    state: params.state,
    today: params.today,
  });

  const activeAgeQuery = useActiveMoneyAge({
    ...(params.state.currency === null ? {} : { currency: params.state.currency }),
    ...(params.state.orderState === null ? {} : { orderState: params.state.orderState }),
    ...(params.state.store.trim() === "" ? {} : { store: params.state.store.trim() }),
  });
  const budgets = useBookBudgets();
  const historySummary = useHistorySummary();

  const activeAge = toStatisticsScopeState({ query: activeAgeQuery });
  const budgetScope = toStatisticsScopeState({ query: budgets });
  const completedOrders = toStatisticsCompletedOrders(
    toStatisticsScopeState({ query: historySummary }),
  );

  const currencies = view === undefined ? [] : statisticsCurrencies(view);
  const storeNames = (view?.byStore ?? []).map((entry) => entry.store);
  const displayCurrency = resolveStatisticsDisplayCurrency({
    available: currencies,
    currencyFilter: params.state.currency,
    requested: params.requestedDisplayCurrency,
  });

  const filters = {
    currencyFilter: params.state.currency,
    displayCurrency,
    orderState: params.state.orderState,
    store: params.state.store.trim() === "" ? null : params.state.store.trim(),
  };
  const drilldown: StatisticsDrilldownContext = { ...filters, isStale: period.isUpdating };
  const currentDrilldown: StatisticsDrilldownContext = {
    ...filters,
    isStale: activeAge.isUpdating,
  };

  const currentLabel = formatPeriodRange({
    from: view?.meta.currentPeriod.from ?? null,
    locale,
    to: view?.meta.currentPeriod.to ?? null,
  });
  const comparisonLabel =
    comparisonPeriod === null
      ? null
      : formatPeriodRange({ from: comparisonPeriod.from, locale, to: comparisonPeriod.to });
  const currentSource = view?.meta.currentSource ?? null;

  const showAllTime = () => {
    statisticsBodyRef.current?.focus();
    params.setPeriod("all_time");
  };

  const retryEmptyEvidence = () => {
    if (completedOrders.status === "error") completedOrders.retry();
    if (undatedOrders.status === "error") undatedOrders.retry();
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex items-center gap-3">
          <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
            {t("title")}
          </h1>
          <TitleLeaf />
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      <StatisticsToolbar meta={view?.meta ?? null} params={params} stores={storeNames} />

      <StatisticsDisplayCurrency
        available={currencies}
        currencyFilter={params.state.currency}
        onChange={params.setDisplayCurrency}
        value={displayCurrency}
      />

      {period.isUpdating || (period.isRefreshing && !period.isRefetchError) ? (
        <StatisticsRefreshingNote />
      ) : null}

      <RefetchErrorBanner
        state={
          period.isRefetchError ? { isRetrying: period.isRefreshing, onRetry: period.retry } : null
        }
      />

      {currentSource !== null && currentSource.isTruncated && currentSource.maxOrders !== null ? (
        <StatisticsTruncationNotice
          loadedOrdersCount={currentSource.loadedOrdersCount}
          maxOrders={currentSource.maxOrders}
        />
      ) : null}

      <section
        aria-label={t("resultsLabel")}
        className={RETRY_FOCUS_RING.onTarget}
        ref={statisticsBodyRef}
        tabIndex={-1}
      >
        <StatisticsBody
          activeAgeCard={<StatisticsActiveAge drilldown={currentDrilldown} scope={activeAge} />}
          budgetCard={
            <StatisticsBudget
              currency={params.budgetCurrency}
              onCurrencyChange={params.setBudgetCurrency}
              scope={budgetScope}
            />
          }
          comparisonLabel={comparisonLabel}
          completedOrders={completedOrders}
          currentLabel={currentLabel}
          displayCurrency={displayCurrency}
          drilldown={drilldown}
          metric={metric}
          noOrdersEmpty={
            <StatisticsNoOrdersEmpty
              retryButtonRef={retryButtonRef}
              withRetryFocus={withRetryFocus}
            />
          }
          onMetricChange={setMetric}
          onRetry={withRetryFocus(period.retry)}
          onRetryEmptyEvidence={withRetryFocus(retryEmptyEvidence)}
          onShowAllTime={showAllTime}
          params={params}
          period={period}
          retryButtonRef={retryButtonRef}
          undatedOrders={undatedOrders}
        />
      </section>
    </div>
  );
}

function StatisticsBody({
  activeAgeCard,
  budgetCard,
  comparisonLabel,
  completedOrders,
  currentLabel,
  displayCurrency,
  drilldown,
  metric,
  noOrdersEmpty,
  onMetricChange: setMetric,
  onRetry,
  onRetryEmptyEvidence,
  onShowAllTime,
  params,
  period,
  retryButtonRef,
  undatedOrders,
}: StatisticsBodyProps) {
  const t = useTranslations("delivery.statistics");
  const [highlightedBucketKey, setHighlightedBucketKey] = useState<Nullable<string>>(null);
  const [storeMetric, setStoreMetric] = useState<StoreMetric>("spend");
  const storeHighlight = useStoreHighlight();
  const view = period.data;

  if (period.isInitialError) {
    return (
      <div className="flex flex-col gap-6">
        <StatisticsError onRetry={onRetry} retryButtonRef={retryButtonRef} />
        {budgetCard}
        {activeAgeCard}
      </div>
    );
  }

  if (view === undefined) {
    return <StatisticsSkeleton activeAge={activeAgeCard} budget={budgetCard} />;
  }

  const hasActiveOrders = view.snapshot.activeOrdersCount > 0;
  const activeAge = hasActiveOrders ? activeAgeCard : null;

  if (!hasAnyOrders(view)) {
    const emptyKind = statisticsEmptyKind({
      activeOrdersCount: view.snapshot.activeOrdersCount,
      completedOrders,
      hasActiveFilters: params.hasActiveFilters,
      undatedOrders,
    });

    if (emptyKind === "no_orders") {
      return (
        <div className="flex flex-col gap-6">
          {noOrdersEmpty}
          {budgetCard}
        </div>
      );
    }

    if (emptyKind === "error") {
      return (
        <div className="flex flex-col gap-6">
          <StatisticsError onRetry={onRetryEmptyEvidence} retryButtonRef={retryButtonRef} />
          {budgetCard}
          {activeAge}
        </div>
      );
    }

    if (emptyKind === "pending") {
      return (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-64 w-full rounded-xl" />
          {budgetCard}
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-6">
        {displayCurrency === null || !hasActiveOrders ? null : (
          <StatisticsKpi currency={displayCurrency} snapshot={view.snapshot} view={view} />
        )}
        {budgetCard}
        <StatisticsPeriodEmpty
          kind={emptyKind}
          onChangePeriod={
            params.state.period === "all_time" ? undefined : () => params.setPeriod("all_time")
          }
          onResetFilters={params.clearFilters}
          onShowAllTime={onShowAllTime}
        />
        {activeAge}
      </div>
    );
  }

  if (displayCurrency === null) {
    return (
      <div className="flex flex-col gap-6">
        <StatisticsSectionState
          description={t("displayCurrency.noneDescription")}
          kind="insufficient"
          title={t("displayCurrency.none")}
        />
        {budgetCard}
        {activeAge}
      </div>
    );
  }

  return (
    <RefreshingRegion
      className="flex flex-col gap-6"
      dimmed={period.isUpdating}
      interactionBlocked={period.isUpdating}
      isRefreshing={period.isRefreshing || period.isUpdating}
    >
      <StatisticsKpi currency={displayCurrency} snapshot={view.snapshot} view={view} />

      {budgetCard}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="grid lg:col-span-2">
          <StatisticsDynamics
            comparisonLabel={comparisonLabel}
            currency={displayCurrency}
            currentLabel={currentLabel}
            drilldown={drilldown}
            dynamics={view.dynamics}
            highlightedBucketKey={highlightedBucketKey}
            metric={metric}
            onHighlightBucket={setHighlightedBucketKey}
            onMetricChange={setMetric}
          />
        </div>
        <StatisticsPulse
          comparisonLabel={comparisonLabel}
          currency={displayCurrency}
          highlightedBucketKey={highlightedBucketKey}
          insights={view.insights}
          metric={metric}
          onHighlightBucket={setHighlightedBucketKey}
          records={view.records}
        />
      </div>

      <StatisticsCalendar
        coverage={view.calendarCoverage}
        daily={view.daily}
        drilldown={drilldown}
        isTruncated={view.meta.currentSource.isTruncated}
        period={view.meta.currentPeriod}
        today={params.today}
      />

      <StatisticsCosts currency={displayCurrency} view={view} />

      <StatisticsSection
        action={<StatisticsCurrencyBadge currency={displayCurrency} />}
        description={t("storesGroup.subtitle")}
        icon="cart"
        title={t("storesGroup.title")}
      >
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[45fr_55fr]">
          <div className="flex min-w-0 flex-col gap-3">
            <StatisticsMetricTabs
              label={t("stores.metricLabel")}
              metrics={STORE_METRICS}
              onChange={setStoreMetric}
              optionLabel={(value) => t(`stores.metrics.${value}`)}
              value={storeMetric}
            />
            <StatisticsStores
              activeStoreKey={storeHighlight.activeStoreKey}
              bestValueStores={view.bestValueStoreByCurrency}
              currency={displayCurrency}
              drilldown={drilldown}
              metric={storeMetric}
              onHover={storeHighlight.hover}
              stores={view.byStore}
            />
          </div>
          <StatisticsStoreMap
            activeStoreKey={storeHighlight.activeStoreKey}
            currency={displayCurrency}
            drilldown={drilldown}
            onHover={storeHighlight.hover}
            onSelect={storeHighlight.select}
            selectedStoreKey={storeHighlight.selectedStoreKey}
            stores={view.byStore}
          />
        </div>
      </StatisticsSection>

      <div
        className={cn("grid grid-cols-1 items-stretch gap-4", hasActiveOrders && "lg:grid-cols-2")}
      >
        <StatisticsLifecycle
          comparisonLabel={comparisonLabel}
          currentLabel={currentLabel}
          drilldown={drilldown}
          includeCancelled={params.state.includeCancelled}
          lifecycle={view.lifecycle}
          period={view.meta.currentPeriod}
        />
        {activeAge}
      </div>

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
        <StatisticsRecords
          currency={displayCurrency}
          drilldown={drilldown}
          records={view.records}
        />
        <div className="flex h-full flex-col lg:col-span-2">
          <StatisticsTopOrders
            currency={displayCurrency}
            drilldown={drilldown}
            financialCoverageByCurrency={view.summary.financialCoverageByCurrency}
            scopeKey={statisticsScopeKey(params.state)}
            topOrdersByCurrency={view.topOrdersByCurrency}
          />
        </div>
      </div>
    </RefreshingRegion>
  );
}

function statisticsScopeKey(state: DeliveryStatisticsQueryState): string {
  return [
    state.period,
    state.from,
    state.to,
    state.currency ?? "",
    state.orderState ?? "",
    state.store.trim(),
    String(state.includeCancelled),
  ].join("|");
}
