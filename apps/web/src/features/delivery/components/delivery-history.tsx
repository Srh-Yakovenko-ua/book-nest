"use client";

import type { Nullable } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";

import { SummaryError } from "@/components/summary-error";
import { useUnreadBookSave } from "@/features/books/api/use-unread-book-save";
import { useProfileTimeZone } from "@/features/settings";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  summaryErrorOwner,
  toContentRequest,
} from "@/lib/content-state";
import { todayIsoDay } from "@/lib/iso-day";

import type { DeliveryRevealTarget } from "../hooks/use-reveal-delivery-target";
import type { HistoryOrderCardModel } from "../model/history-order-card-model";
import type { HistorySummaryLabels } from "../model/history-summary-cards";
import type { DeliveryLatestReceiptState } from "./delivery-history-sidebar";
import type { HistoryContent } from "./delivery-history-view";

import { DELIVERY_WRITES } from "../api/delivery-keys";
import { useCancelledFollowUp } from "../api/use-cancelled-follow-up";
import { useHistoryList } from "../api/use-history-list";
import { useHistoryOutcome } from "../api/use-history-outcome";
import { useHistorySummary } from "../api/use-history-summary";
import { useRevealDeliveryTarget } from "../hooks/use-reveal-delivery-target";
import { deliveryScopeTotal } from "../model/delivery-scope-total";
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
  const tCard = useTranslations("delivery.card");
  const tHistoryCard = useTranslations("delivery.history.card");
  const tLibraryCard = useTranslations("books.library.card");
  const tBadge = useTranslations("delivery.badge");
  const locale = useLocale();
  const timeZone = useProfileTimeZone();
  const today = todayIsoDay(timeZone);
  const router = useRouter();

  const params = useHistoryParams();
  const listQuery = useHistoryList(params.listParams);
  const hasUnreadSave = useUnreadBookSave({ mutationKeys: [DELIVERY_WRITES], read: listQuery });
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
        addedOn: (date) => tCard("addedOn", { date }),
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
  const summaryData = summaryQuery.data;
  const loadedCount = listQuery.data === undefined ? undefined : items.length;
  const historyTotal = deliveryScopeTotal({
    loadedCount,
    summaryTotal:
      summaryData === undefined
        ? undefined
        : summaryData.receivedOrdersCount + summaryData.cancelledOrdersCount,
  });
  const tabTotal = deliveryScopeTotal({
    loadedCount,
    summaryTotal: isCancelledTab
      ? summaryData?.cancelledOrdersCount
      : summaryData?.receivedOrdersCount,
    unfilteredListTotal: hasActiveQuery || listQuery.isPlaceholderData ? undefined : listTotal,
  });
  const listState = resolveContentState({
    base: countEvidence(historyTotal),
    context: countEvidence(tabTotal),
    criteria: { hasFilters: params.hasActiveFilters, hasSearch: params.hasActiveSearch },
    loadedCount,
    pageCount: listQuery.data?.pages.length,
    request: toContentRequest(listQuery),
  });
  const content = historyContent({ items, listState });

  const historyChrome = collectionChrome({ baseTotal: historyTotal, hasQuery: hasActiveQuery });
  const tabChrome = collectionChrome({
    baseTotal: tabTotal,
    hasQuery: hasActiveQuery,
    initialError: listState.base.kind === "error",
  });
  const summaryOwner = summaryErrorOwner({
    listFailed: listState.base.kind === "error",
    summaryFailed: summaryQuery.isLoadingError,
  });

  const summaryLabels: HistorySummaryLabels = {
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
  };
  const summaryCards =
    summaryData === undefined
      ? []
      : buildHistorySummaryCards({ labels: summaryLabels, locale, summary: summaryData });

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
    summary: summaryData ?? null,
    timeZone,
    today,
  });
  const latestReceipt: DeliveryLatestReceiptState =
    summaryData !== undefined
      ? { kind: "ready", model: latestReceiptCard }
      : summaryQuery.isLoadingError
        ? { kind: "unavailable" }
        : { kind: "loading" };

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
  const outcome = outcomeQuery.data ?? null;
  const hasCancelledBlocks =
    followUp !== null &&
    (followUp.outcomes !== null || followUp.plans !== null || followUp.unresolved !== null);
  const hasReceivedBlocks =
    latestReceipt.kind !== "unavailable" ||
    outcomeQuery.isPending ||
    (outcome !== null && (outcome.unreadReceived !== null || outcome.seriesInsights.length > 0));
  const showsSidebar =
    historyChrome.showMetrics &&
    (isCancelledTab
      ? followUpQuery.isPending || followUpQuery.isError || hasCancelledBlocks
      : hasReceivedBlocks);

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
      latestReceipt={latestReceipt}
      onRevealLatestReceipt={revealLatestReceipt}
      outcome={outcome}
      revealResetsFilters={receiptNeedsReset}
    />
  );
  const overviewSidebar = showsSidebar
    ? {
        blocks: sidebarBlocks,
        label: isCancelledTab ? tSidebar("tabs.cancelled") : tSidebar("tabs.received"),
      }
    : undefined;
  const summaryHostsOverview = historyChrome.showMetrics && summaryOwner === "none";
  const summaryRegion =
    historyChrome.showMetrics && summaryOwner !== "collection" ? (
      <SummaryError
        state={summaryOwner === "summary" ? { onRetry: () => void summaryQuery.refetch() } : null}
      >
        <DeliverySummaryCards
          cards={summaryCards}
          isLoading={summaryQuery.isPending}
          mobileAction={
            <DeliveryOverviewPanel
              detailsTitle={tSummary("mobile.title")}
              isLoading={summaryQuery.isPending}
              sidebar={overviewSidebar}
              summaryCards={summaryCards}
            />
          }
          refetchError={
            summaryQuery.isRefetchError
              ? {
                  isRetrying: summaryQuery.isRefetching,
                  onRetry: () => void summaryQuery.refetch(),
                }
              : null
          }
        />
      </SummaryError>
    ) : null;
  const detachedOverview =
    summaryHostsOverview || overviewSidebar === undefined ? null : (
      <div className="sm:hidden">
        <DeliveryOverviewPanel
          detailsTitle={tSummary("mobile.title")}
          isLoading={false}
          sidebar={overviewSidebar}
          summaryCards={null}
        />
      </div>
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
      activity={listState.activity}
      content={content}
      onClearAll={clearAllAndFocusSearch}
      onClearSearch={clearSearchAndFocus}
      onGoToInTransit={() => router.push("/delivery/in-transit")}
      onLoadMore={() => {
        if (listState.activity.canLoadMore) void listQuery.fetchNextPage();
      }}
      onRetry={() => retryFailedQueries([listQuery, summaryQuery])}
      onTabChange={params.setTab}
      refetchError={
        listState.activity.refetchFailed
          ? {
              hasUnreadSave,
              isRetrying: listState.activity.update === "refreshing",
              onRetry: () => void listQuery.refetch(),
            }
          : null
      }
      renderCard={renderCard}
      showTabs={historyChrome.showTools}
      showToolbar={tabChrome.showTools}
      sidebar={
        showsSidebar ? (
          <DeliveryHistorySidebar tab={params.tab}>{sidebarBlocks}</DeliveryHistorySidebar>
        ) : undefined
      }
      summary={
        summaryRegion === null && detachedOverview === null ? null : (
          <div className="flex flex-col gap-2.5">
            {summaryRegion}
            {detachedOverview}
          </div>
        )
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
              loadedCount,
            },
            hasCriteria: hasActiveQuery,
            status: contentResultsStatus(listState),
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

function historyContent({
  items,
  listState,
}: {
  items: HistoryOrderCardModel[];
  listState: ResolvedContentState;
}): HistoryContent {
  const { base } = listState;

  switch (base.kind) {
    case "empty":
      return historyEmptyContent(base.reason);
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      return { items, kind: "ready" };
    default:
      return assertNever(base);
  }
}

function historyEmptyContent(reason: EmptyReason): HistoryContent {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return { kind: "no-results", reason };
    case "contextual":
    case "neutral":
      return { kind: "empty", scope: "tab" };
    case "initial":
      return { kind: "empty", scope: "history" };
    default:
      return assertNever(reason);
  }
}
