"use client";

import type { Nullable } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { useProfileTimeZone } from "@/features/settings";
import { useRouter } from "@/i18n/navigation";
import { collectionChrome } from "@/lib/collection-chrome";
import { collectionResultsStatus } from "@/lib/collection-results";
import { todayIsoDay } from "@/lib/iso-day";

import type { DeliveryRevealTarget } from "../hooks/use-reveal-delivery-target";
import type { HistoryOrderCardModel } from "../model/history-order-card-model";
import type { HistoryContent } from "./delivery-history-view";

import { useCancelledFollowUp } from "../api/use-cancelled-follow-up";
import { useHistoryList } from "../api/use-history-list";
import { useHistoryOutcome } from "../api/use-history-outcome";
import { useHistorySummary } from "../api/use-history-summary";
import { useRevealDeliveryTarget } from "../hooks/use-reveal-delivery-target";
import { toHistoryOrderCards } from "../model/history-order-card-model";
import { buildHistorySummaryCards } from "../model/history-summary-cards";
import { buildDeliveryLatestReceiptCard } from "../model/latest-receipt-card";
import { useHistoryParams } from "../model/use-history-params";
import { DeliveryHistoryCard } from "./delivery-history-card";
import {
  DeliveryHistoryCancelledBlocks,
  DeliveryHistoryReceivedBlocks,
  DeliveryHistorySidebar,
} from "./delivery-history-sidebar";
import { DeliveryHistoryToolbar } from "./delivery-history-toolbar";
import { DeliveryHistoryView } from "./delivery-history-view";
import { DeliveryOverviewPanel } from "./delivery-overview-panel";
import { DeliverySummaryCards } from "./delivery-summary-cards";

export function DeliveryHistory() {
  const tLatestReceipt = useTranslations("delivery.history.latestReceipt");
  const tSidebar = useTranslations("delivery.history.sidebar");
  const tSummary = useTranslations("delivery.history.summary");
  const tHistoryCard = useTranslations("delivery.history.card");
  const tLibraryCard = useTranslations("books.library.card");
  const tBadge = useTranslations("delivery.badge");
  const locale = useLocale();
  const timeZone = useProfileTimeZone();
  const today = todayIsoDay(timeZone);
  const router = useRouter();

  const params = useHistoryParams();
  const listQuery = useHistoryList(params.listParams);
  const summaryQuery = useHistorySummary();
  const outcomeQuery = useHistoryOutcome();
  const isCancelledTab = params.tab === "cancelled";
  const followUpQuery = useCancelledFollowUp({ enabled: isCancelledTab });
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const pages = listQuery.data?.pages ?? [];
  const listTotal = pages[0]?.totalCount;
  const items: HistoryOrderCardModel[] = toHistoryOrderCards(
    pages.flatMap((page) => page.items),
    {
      labels: {
        cancelledOn: (date) => tHistoryCard("cancelledOn", { date }),
        expectedOn: (date) => tHistoryCard("expectedOn", { date }),
        receivedOn: (date) => tHistoryCard("receivedOn", { date }),
        seriesPosition: (position, total) => tLibraryCard("seriesPosition", { position, total }),
        status: (key) => tBadge(key),
      },
      locale,
      search: params.state.q,
      tab: params.tab,
      timeZone,
    },
  );

  const hasActiveQuery = params.hasActiveFilters || params.hasActiveSearch;
  const content: HistoryContent = listQuery.isLoadingError
    ? { kind: "error" }
    : listQuery.isPending
      ? { kind: "loading" }
      : items.length === 0
        ? hasActiveQuery
          ? {
              isRefreshing: listQuery.isPlaceholderData,
              kind: "filtered-empty",
              reset: params.hasActiveFilters ? "all" : "search",
            }
          : { kind: "empty" }
        : { isRefreshing: listQuery.isPlaceholderData, items, kind: "ready" };

  const historyOrdersTotal =
    summaryQuery.data === undefined
      ? undefined
      : Math.max(
          summaryQuery.data.receivedOrdersCount + summaryQuery.data.cancelledOrdersCount,
          items.length,
        );
  const chrome = collectionChrome({ baseTotal: historyOrdersTotal, hasQuery: hasActiveQuery });

  const isTrueEmpty = listTotal === 0 && !listQuery.isPlaceholderData && !hasActiveQuery;
  const hasOtherHistory = historyOrdersTotal !== undefined && historyOrdersTotal > 0;

  const summaryCards = buildHistorySummaryCards({
    labels: {
      cancelled: {
        empty: tSummary("cancelled.empty"),
        label: tSummary("cancelled.label"),
        orders: (count) => tSummary("cancelled.orders", { count }),
      },
      completed: {
        empty: tSummary("completed.empty"),
        label: tSummary("completed.label"),
        withCancellations: (count) => tSummary("completed.withCancellations", { count }),
        withoutCancellations: (count) => tSummary("completed.withoutCancellations", { count }),
      },
      mobile: (key) => ({
        compact: tSummary(`mobile.compact.${key}`),
        detailed: tSummary(`mobile.detailed.${key}`),
      }),
      received: {
        empty: tSummary("received.empty"),
        label: tSummary("received.label"),
        orders: (count) => tSummary("received.orders", { count }),
        shipments: (count) => tSummary("received.shipments", { count }),
      },
      seriesToppedUp: {
        allStandalone: (count) => tSummary("seriesToppedUp.allStandalone", { count }),
        empty: tSummary("seriesToppedUp.empty"),
        label: tSummary("seriesToppedUp.label"),
        seriesBooks: (count) => tSummary("seriesToppedUp.seriesBooks", { count }),
        standalone: (count) => tSummary("seriesToppedUp.standalone", { count }),
      },
      units: {
        books: (count) => tSummary("units.books", { count }),
        orders: (count) => tSummary("units.orders", { count }),
        series: (count) => tSummary("units.series", { count }),
      },
    },
    locale,
    summary: summaryQuery.data ?? null,
  });

  const loadedShipmentIds = items.flatMap((item) =>
    item.shipments.flatMap((group) => (group.id === null ? [] : [group.id])),
  );
  const reveal = useRevealDeliveryTarget({
    fetchNextPage: () => void listQuery.fetchNextPage(),
    hasNextPage: listQuery.hasNextPage,
    isFetchingNextPage: listQuery.isFetchingNextPage,
    isShowingPreviousList: listQuery.isPlaceholderData,
    loadedOrderIds: items.map((item) => item.id),
    loadedShipmentIds,
  });
  const revealedTarget = reveal.revealed;

  const latestReceiptCard = buildDeliveryLatestReceiptCard({
    labels: {
      booksCount: (count) => tLatestReceipt("booksCount", { count }),
      daysAgo: (count) => tLatestReceipt("daysAgo", { count }),
      sameDay: (count) => tLatestReceipt("sameDay", { count }),
      today: tLatestReceipt("today"),
      yesterday: tLatestReceipt("yesterday"),
    },
    locale,
    summary: summaryQuery.data ?? null,
    timeZone,
    today,
  });

  const receiptTarget: Nullable<DeliveryRevealTarget> =
    latestReceiptCard === null
      ? null
      : latestReceiptCard.shipmentId === null
        ? { id: latestReceiptCard.orderId, kind: "order" }
        : { id: latestReceiptCard.shipmentId, kind: "shipment" };

  const receiptNeedsReset =
    receiptTarget !== null &&
    (params.hasActiveSearch || params.hasActiveFilters) &&
    !(receiptTarget.kind === "order" ? items.map((item) => item.id) : loadedShipmentIds).includes(
      receiptTarget.id,
    );

  function clearAllCriteria() {
    params.clearAll();
    setSearchResetKey((key) => key + 1);
  }

  function clearAllAndFocusSearch() {
    clearAllCriteria();
    searchInputRef.current?.focus();
  }

  function clearSearchAndFocus() {
    params.clearSearch();
    setSearchResetKey((key) => key + 1);
    searchInputRef.current?.focus();
  }

  function revealLatestReceipt() {
    if (receiptTarget === null) return;
    if (receiptNeedsReset) clearAllCriteria();
    reveal.request(receiptTarget);
  }

  const followUp = followUpQuery.data ?? null;
  const hasCancelledBlocks =
    followUp !== null &&
    (followUp.outcomes !== null || followUp.plans !== null || followUp.unresolved !== null);
  const showsSidebar =
    chrome.showMetrics &&
    (!isCancelledTab || followUpQuery.isPending || followUpQuery.isError || hasCancelledBlocks);

  const sidebarBlocks = isCancelledTab ? (
    <DeliveryHistoryCancelledBlocks
      followUp={followUp}
      isError={followUpQuery.isError}
      isLoading={followUpQuery.isPending}
      onRetry={() => void followUpQuery.refetch()}
    />
  ) : (
    <DeliveryHistoryReceivedBlocks
      isOutcomeLoading={outcomeQuery.isPending}
      isReceiptLoading={summaryQuery.isPending}
      latestReceipt={latestReceiptCard}
      onRevealLatestReceipt={revealLatestReceipt}
      outcome={outcomeQuery.data ?? null}
      revealResetsFilters={receiptNeedsReset}
    />
  );

  const renderCard = (model: HistoryOrderCardModel) => (
    <DeliveryHistoryCard
      key={model.id}
      model={model}
      revealedOrderId={revealedTarget?.kind === "order" ? revealedTarget.id : null}
      revealedShipmentId={revealedTarget?.kind === "shipment" ? revealedTarget.id : null}
      search={params.state.q}
    />
  );

  return (
    <DeliveryHistoryView
      content={content}
      onClearAll={clearAllAndFocusSearch}
      onClearSearch={clearSearchAndFocus}
      onGoToInTransit={() => router.push("/delivery/in-transit")}
      onLoadMore={() => void listQuery.fetchNextPage()}
      onRetry={() => void listQuery.refetch()}
      onTabChange={params.setTab}
      pagination={{
        hasNextPage: listQuery.hasNextPage,
        isFetchingNextPage: listQuery.isFetchingNextPage,
        isFetchNextPageError: listQuery.isFetchNextPageError,
      }}
      refetchError={
        listQuery.isRefetchError
          ? { isRetrying: listQuery.isRefetching, onRetry: () => void listQuery.refetch() }
          : null
      }
      renderCard={renderCard}
      showTabs={!isTrueEmpty || hasOtherHistory}
      showToolbar={!isTrueEmpty}
      sidebar={
        showsSidebar ? (
          <DeliveryHistorySidebar tab={params.tab}>{sidebarBlocks}</DeliveryHistorySidebar>
        ) : undefined
      }
      summary={
        chrome.showMetrics ? (
          <DeliverySummaryCards
            cards={summaryCards}
            isLoading={summaryQuery.isPending}
            mobileAction={
              <DeliveryOverviewPanel
                detailsTitle={tSummary("mobile.title")}
                isLoading={summaryQuery.isPending}
                sidebar={
                  showsSidebar
                    ? {
                        blocks: sidebarBlocks,
                        label: isCancelledTab
                          ? tSidebar("tabs.cancelled")
                          : tSidebar("tabs.received"),
                      }
                    : undefined
                }
                summaryCards={summaryCards}
              />
            }
          />
        ) : null
      }
      tab={params.tab}
      toolbar={
        <DeliveryHistoryToolbar
          advanced={params.advanced}
          advancedCount={params.advancedCount}
          canSortByPrice={params.canSortByPrice}
          onApplyAdvanced={params.applyAdvanced}
          onClearAll={clearAllCriteria}
          onClearSearch={params.clearSearch}
          onSearch={params.setSearch}
          onSortChange={params.setSort}
          results={{
            counts: {
              filteredTotal: listTotal,
              loadedCount: listQuery.data === undefined ? undefined : items.length,
            },
            hasCriteria: hasActiveQuery,
            status: collectionResultsStatus({
              isError: listQuery.isError,
              isFetching: listQuery.isFetching,
              isFetchingNextPage: listQuery.isFetchingNextPage,
              isPending: listQuery.isPending,
              isPlaceholderData: listQuery.isPlaceholderData,
            }),
            totalBooks: pages[0]?.totalBooksCount,
          }}
          searchInputRef={searchInputRef}
          searchResetKey={searchResetKey}
          searchValue={params.state.q}
          sort={params.sort}
          tab={params.tab}
        />
      }
    />
  );
}
