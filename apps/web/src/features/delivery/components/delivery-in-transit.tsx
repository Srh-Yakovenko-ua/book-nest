"use client";

import type { ActiveShipmentStatus, InTransitAttentionReason, Nullable } from "@app/shared";

import { IN_TRANSIT_ATTENTION_FILTER } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { CollectionPresence } from "@/lib/collection-presence";
import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";

import { UiIcon } from "@/components/icons";
import { SummaryError } from "@/components/summary-error";
import { Button } from "@/components/ui/button";
import { useUnreadBookSave } from "@/features/books/api/use-unread-book-save";
import { CancelDeliveryDialog } from "@/features/books/components/cancel-delivery-dialog";
import { useDeliveryErrorText } from "@/features/books/hooks/use-delivery-error-text";
import { bookCreateHref } from "@/features/books/model/book-create-href";
import { useProfileTimeZone } from "@/features/settings";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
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
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { DeliverySummaryLabels } from "../model/in-transit-summary-cards";
import type { DeliveryOrderBookModel, DeliveryOrderCardModel } from "../model/order-card-model";
import type { InTransitSidebarSummary } from "./delivery-in-transit-sidebar";
import type { DeliveryContent } from "./delivery-in-transit-view";

import { DELIVERY_WRITES } from "../api/delivery-keys";
import { bookOrderQueryOptions } from "../api/use-book-order";
import { useInTransitImpact } from "../api/use-in-transit-impact";
import { useInTransitList } from "../api/use-in-transit-list";
import { useInTransitQuickCounts } from "../api/use-in-transit-quick-counts";
import { useInTransitSummary } from "../api/use-in-transit-summary";
import {
  usePendingShipmentStatusIds,
  useSetShipmentStatus,
} from "../api/use-order-shipment-actions";
import { useOrderableBooksPresence } from "../api/use-orderable-books-presence";
import { useRevealDeliveryTarget } from "../hooks/use-reveal-delivery-target";
import { deliveryScopeTotal } from "../model/delivery-scope-total";
import { useDeliverySelectionStore } from "../model/delivery-selection-store";
import {
  toDeliveryAttentionReason,
  toInTransitQuickCountsParams,
} from "../model/in-transit-params";
import { buildDeliverySummaryCards } from "../model/in-transit-summary-cards";
import { buildDeliveryNextShipmentCard } from "../model/next-shipment-card";
import { toDeliveryOrderCards, toSelectableShipments } from "../model/order-card-model";
import { useCreateOrderRequest } from "../model/use-create-order-request";
import { useInTransitParams } from "../model/use-in-transit-params";
import { CreateBookOrderDialog } from "./create-book-order-dialog";
import { DeliveryBulkBar } from "./delivery-bulk-bar";
import { DeliveryInTransitSidebar } from "./delivery-in-transit-sidebar";
import { DeliveryInTransitView } from "./delivery-in-transit-view";
import { DeliveryOrderCard } from "./delivery-order-card";
import { DeliveryOverviewPanel } from "./delivery-overview-panel";
import { DeliveryReceiveDialog, type DeliveryReceiveTarget } from "./delivery-receive-dialog";
import { DeliverySummaryCards } from "./delivery-summary-cards";
import { DeliveryToolbar } from "./delivery-toolbar";
import { OrderItemPriceDialog } from "./order-item-price-dialog";
import {
  type OrderShipmentAction,
  OrderShipmentActionDialog,
} from "./order-shipment-action-dialog";

export function DeliveryInTransit() {
  const t = useTranslations("delivery");
  const tSummary = useTranslations("delivery.summary");
  const tBadge = useTranslations("delivery.badge");
  const tToast = useTranslations("delivery.toast");
  const tLibraryCard = useTranslations("books.library.card");
  const tNextShipment = useTranslations("delivery.nextShipment");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());
  const router = useRouter();
  const deliveryErrorText = useDeliveryErrorText();

  const params = useInTransitParams();
  const listQuery = useInTransitList(params.listParams);
  const hasUnreadSave = useUnreadBookSave({ mutationKeys: [DELIVERY_WRITES], read: listQuery });
  const quickCountsQuery = useInTransitQuickCounts(toInTransitQuickCountsParams(params.listParams));
  const summaryQuery = useInTransitSummary();
  const impactQuery = useInTransitImpact();
  const orderablePresence = useOrderableBooksPresence();
  const createOrderRequest = useCreateOrderRequest(orderablePresence);
  const setShipmentStatus = useSetShipmentStatus();
  const pendingShipmentIds = usePendingShipmentStatusIds();

  const clearSelection = useDeliverySelectionStore((state) => state.clear);
  const enterSelection = useDeliverySelectionStore((state) => state.enterSelection);
  const exitSelection = useDeliverySelectionStore((state) => state.exitSelection);
  const selectAllShipments = useDeliverySelectionStore((state) => state.selectAll);
  const selectedIds = useDeliverySelectionStore((state) => state.selectedIds);
  const selectionMode = useDeliverySelectionStore((state) => state.selectionMode);
  const toggleSelectShipment = useDeliverySelectionStore((state) => state.toggle);

  const [editBook, setEditBook] = useState<Nullable<DeliveryOrderBookModel>>(null);
  const [cancelBook, setCancelBook] = useState<Nullable<DeliveryOrderBookModel>>(null);
  const [receiveTarget, setReceiveTarget] = useState<Nullable<DeliveryReceiveTarget>>(null);
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [manageAction, setManageAction] = useState<Nullable<OrderShipmentAction>>(null);
  const [preparingOrderId, setPreparingOrderId] = useState<Nullable<string>>(null);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const isCreateOrderOpen = createOrderOpen || createOrderRequest.isOpen;

  function changeCreateOrderOpen(open: boolean) {
    setCreateOrderOpen(open);
    if (!open) createOrderRequest.dismiss();
  }

  function addBookToWishlist() {
    router.push(bookCreateHref({ ownershipStatus: "want_to_buy" }));
  }

  async function openManageAction(action: OrderShipmentAction) {
    if (action.kind !== "edit-order") {
      setManageAction(action);
      return;
    }

    setPreparingOrderId(action.order.id);
    const scope = captureSession();
    try {
      await queryClient.fetchQuery(bookOrderQueryOptions(action.order.id));
      setManageAction(action);
    } catch {
      if (isCurrentSession(scope)) toast.error(t("states.error.title"));
    } finally {
      setPreparingOrderId(null);
    }
  }

  const pages = listQuery.data?.pages ?? [];
  const listTotal = pages[0]?.totalCount;
  const loadedItems = pages.flatMap((page) => page.items);
  const orders = toDeliveryOrderCards(loadedItems, {
    labels: {
      addedOn: (date) => t("card.addedOn", { date }),
      badge: (key) => tBadge(key),
      free: t("freeOrder"),
      orderStatus: (key) => t(`orderStatus.${key}`),
      seriesPosition: (position, total) => tLibraryCard("seriesPosition", { position, total }),
    },
    locale,
  });

  const hasActiveQuery = params.hasActiveFilters || params.hasActiveSearch;
  const summaryData = summaryQuery.data;
  const loadedCount = listQuery.data === undefined ? undefined : orders.length;
  const baseTotal = deliveryScopeTotal({
    loadedCount,
    summaryTotal: summaryData?.activeOrdersCount,
    unfilteredListTotal: hasActiveQuery || listQuery.isPlaceholderData ? undefined : listTotal,
  });
  const listState = resolveContentState({
    base: countEvidence(baseTotal),
    criteria: { hasFilters: params.hasActiveFilters, hasSearch: params.hasActiveSearch },
    loadedCount,
    pageCount: listQuery.data?.pages.length,
    request: toContentRequest(listQuery),
  });
  const isUpdatingCriteria = listState.activity.update === "updating-criteria";

  const loadedShipmentIds = loadedItems.flatMap((item) =>
    item.shipment === null ? [] : [item.shipment.id],
  );
  const reveal = useRevealDeliveryTarget({
    fetchNextPage: () => void listQuery.fetchNextPage(),
    hasNextPage: listQuery.hasNextPage,
    isFetchingNextPage: listQuery.isFetchingNextPage,
    isShowingPreviousList: listQuery.isPlaceholderData,
    loadedOrderIds: orders.map((order) => order.id),
    loadedShipmentIds,
  });
  const revealedTarget = reveal.revealed;

  const selectableShipments = toSelectableShipments(orders);
  const selectableShipmentIdsKey = selectableShipments.map((shipment) => shipment.id).join("\n");

  useEffect(() => {
    const ids = selectableShipmentIdsKey === "" ? [] : selectableShipmentIdsKey.split("\n");
    useDeliverySelectionStore.getState().setAvailable(ids);
  }, [selectableShipmentIdsKey]);

  useEffect(() => () => useDeliverySelectionStore.getState().exitSelection(), []);

  const selectedShipments = selectableShipments.filter((shipment) => selectedIds.has(shipment.id));
  const allVisibleSelected =
    selectableShipments.length > 0 && selectedShipments.length === selectableShipments.length;
  const selectAllChecked: "indeterminate" | boolean =
    selectedShipments.length === 0 ? false : allVisibleSelected ? true : "indeterminate";
  const selectedBooksCount = selectedShipments.reduce(
    (total, shipment) => total + shipment.activeItemsCount,
    0,
  );

  function changeShipmentStatus(shipmentId: string, status: ActiveShipmentStatus) {
    const scope = captureSession();
    void setShipmentStatus.mutateAsync({ shipmentId, status }).then(
      (order) => linkSavedToast({ toastId: toast.success(tToast("statusUpdated")), write: order }),
      (error: unknown) => {
        if (isCurrentSession(scope)) toast.error(deliveryErrorText(error));
      },
    );
  }

  function toggleSelectAll() {
    if (isUpdatingCriteria) return;
    if (allVisibleSelected) clearSelection();
    else selectAllShipments(selectableShipments.map((shipment) => shipment.id));
  }

  const content = inTransitContent({ listState, orderablePresence, orders });
  const chrome = collectionChrome({
    baseTotal,
    hasQuery: hasActiveQuery,
    initialError: listState.base.kind === "error",
  });
  const summaryOwner = summaryErrorOwner({
    listFailed: listState.base.kind === "error",
    summaryFailed: summaryQuery.isLoadingError,
  });
  const activeAttentionReason = toDeliveryAttentionReason(params.filter);

  const summaryLabels: DeliverySummaryLabels = {
    active: {
      empty: tSummary("microfact.active.empty"),
      inTransit: (count) => tSummary("microfact.active.inTransit", { count }),
      label: tSummary("active"),
      ordered: (count) => tSummary("microfact.active.ordered", { count }),
      readyForPickup: (count) => tSummary("microfact.active.readyForPickup", { count }),
    },
    activeOrders: {
      empty: tSummary("microfact.activeOrders.empty"),
      label: tSummary("activeOrders"),
      noShipments: tSummary("microfact.activeOrders.noShipments"),
      shipments: (count) => tSummary("microfact.activeOrders.shipments", { count }),
      split: (count) => tSummary("microfact.activeOrders.split", { count }),
    },
    expectedThisWeek: {
      empty: tSummary("microfact.expectedThisWeek.empty"),
      label: tSummary("expectedThisWeek"),
      onDate: (date) => tSummary("microfact.expectedThisWeek.onDate", { date }),
      today: tSummary("microfact.expectedThisWeek.today"),
      tomorrow: tSummary("microfact.expectedThisWeek.tomorrow"),
    },
    mobile: (key) => ({
      compact: tSummary(`mobile.compact.${key}`),
      detailed: tSummary(`mobile.detailed.${key}`),
    }),
    ordersTotal: {
      average: (amounts) => tSummary("microfact.ordersTotal.average", { amounts }),
      empty: tSummary("microfact.ordersTotal.empty"),
      label: tSummary("ordersTotal"),
    },
    units: {
      books: (count) => tSummary("units.books", { count }),
      orders: (count) => tSummary("units.orders", { count }),
    },
  };

  const summaryCards =
    summaryData === undefined
      ? []
      : buildDeliverySummaryCards({ labels: summaryLabels, locale, summary: summaryData, today });

  const nextShipmentCard = buildDeliveryNextShipmentCard({
    labels: {
      booksCount: (count) => tNextShipment("booksCount", { count }),
      inDays: (count) => tNextShipment("inDays", { count }),
      sameDay: (count) => tNextShipment("sameDay", { count }),
      today: tNextShipment("today"),
      tomorrow: tNextShipment("tomorrow"),
    },
    locale,
    summary: summaryData ?? null,
    today,
  });

  const nextShipmentNeedsReset =
    nextShipmentCard !== null &&
    (params.hasActiveSearch || params.hasActiveFilters) &&
    !loadedShipmentIds.includes(nextShipmentCard.shipmentId);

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

  function revealNextShipment() {
    if (nextShipmentCard === null) return;
    if (nextShipmentNeedsReset) clearAllCriteria();
    reveal.request({ id: nextShipmentCard.shipmentId, kind: "shipment" });
  }

  const sidebarSummary: InTransitSidebarSummary =
    summaryData !== undefined
      ? { attention: summaryData.attention, kind: "ready", nextShipment: nextShipmentCard }
      : summaryQuery.isLoadingError
        ? { kind: "unavailable" }
        : { kind: "loading" };
  const impact = impactQuery.data?.items ?? [];
  const showsSidebar =
    chrome.showMetrics && (sidebarSummary.kind !== "unavailable" || impact.length > 0);

  function selectAttention(reason: InTransitAttentionReason) {
    params.setFilterAndClearSearch(IN_TRANSIT_ATTENTION_FILTER[reason]);
    setSearchResetKey((key) => key + 1);

    const entry = summaryData?.attention.find((item) => item.reason === reason);
    if (entry?.reason !== "unassigned_books" || entry.revealOrderId === null) return;

    reveal.request({ id: entry.revealOrderId, kind: "order" });
  }

  const renderCard = (model: DeliveryOrderCardModel) => (
    <DeliveryOrderCard
      key={model.id}
      model={model}
      onCancelBook={setCancelBook}
      onChangeShipmentStatus={changeShipmentStatus}
      onEditBook={setEditBook}
      onManage={(action) => void openManageAction(action)}
      onReceiveShipment={(shipmentId, bookCount) =>
        setReceiveTarget({ bookCount, kind: "shipment", shipmentId })
      }
      onToggleSelectShipment={toggleSelectShipment}
      pendingShipmentIds={pendingShipmentIds}
      preparingEdit={preparingOrderId === model.id}
      revealedOrderId={revealedTarget?.kind === "order" ? revealedTarget.id : null}
      revealedShipmentId={revealedTarget?.kind === "shipment" ? revealedTarget.id : null}
      selectedShipmentIds={selectedIds}
      selectionMode={selectionMode}
    />
  );

  return (
    <>
      <DeliveryInTransitView
        activity={listState.activity}
        bulkBar={
          selectedShipments.length > 0 && !isUpdatingCriteria ? (
            <DeliveryBulkBar
              bookCount={selectedBooksCount}
              onClear={clearSelection}
              onReceive={() =>
                setReceiveTarget({
                  bookCount: selectedBooksCount,
                  kind: "shipments",
                  shipmentIds: selectedShipments.map((shipment) => shipment.id),
                })
              }
              shipmentCount={selectedShipments.length}
            />
          ) : null
        }
        content={content}
        headerActions={
          content.kind === "no-orderable" ? null : (
            <InTransitHeaderAction
              onAddOrder={() => setCreateOrderOpen(true)}
              onAddToWishlist={addBookToWishlist}
              orderablePresence={orderablePresence}
            />
          )
        }
        onAddToWishlist={addBookToWishlist}
        onClearAll={clearAllAndFocusSearch}
        onClearSearch={clearSearchAndFocus}
        onGoToBooksToBuy={() => router.push("/books-to-buy")}
        onLoadMore={() => {
          if (listState.activity.canLoadMore) void listQuery.fetchNextPage();
        }}
        onRetry={() => retryFailedQueries([listQuery, summaryQuery])}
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
        selectAll={
          selectionMode && selectableShipments.length > 0 && !isUpdatingCriteria
            ? {
                checked: selectAllChecked,
                count: selectedShipments.length,
                onToggle: toggleSelectAll,
              }
            : undefined
        }
        showToolbar={chrome.showTools}
        sidebar={
          showsSidebar ? (
            <DeliveryInTransitSidebar
              activeAttentionReason={activeAttentionReason}
              impact={impact}
              onAttentionSelect={selectAttention}
              onRevealNextShipment={revealNextShipment}
              revealResetsFilters={nextShipmentNeedsReset}
              summary={sidebarSummary}
            />
          ) : null
        }
        summary={
          chrome.showMetrics && summaryOwner !== "collection" ? (
            <SummaryError
              state={
                summaryOwner === "summary" ? { onRetry: () => void summaryQuery.refetch() } : null
              }
            >
              <DeliverySummaryCards
                cards={summaryCards}
                isLoading={summaryQuery.isPending}
                mobileAction={
                  <DeliveryOverviewPanel
                    attention={
                      summaryData === undefined
                        ? undefined
                        : {
                            activeReason: activeAttentionReason,
                            items: summaryData.attention,
                            onSelect: selectAttention,
                          }
                    }
                    detailsTitle={tSummary("mobile.title")}
                    isLoading={summaryQuery.isPending}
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
          ) : null
        }
        toolbar={
          <DeliveryToolbar
            advanced={params.state}
            advancedCount={params.advancedCount}
            filter={params.filter}
            filterCounts={quickCountsQuery.data}
            filterCountsPending={quickCountsQuery.isPending}
            onApplyAdvanced={params.applyAdvanced}
            onClearAll={clearAllCriteria}
            onClearSearch={params.clearSearch}
            onFilterChange={params.setFilter}
            onSearch={params.setSearch}
            onSortChange={params.setSort}
            results={{
              counts: {
                filteredTotal: listTotal,
                loadedCount: listQuery.data === undefined ? undefined : loadedItems.length,
              },
              hasCriteria: hasActiveQuery,
              loadedOrders: orders.length,
              status: contentResultsStatus(listState),
            }}
            searchInputRef={searchInputRef}
            searchResetKey={searchResetKey}
            searchValue={params.state.q}
            selection={
              selectableShipments.length === 0
                ? undefined
                : {
                    isSelecting: selectionMode,
                    onToggle: () => (selectionMode ? exitSelection() : enterSelection()),
                  }
            }
            sort={params.sort}
          />
        }
      />

      {editBook === null ? null : (
        <OrderItemPriceDialog
          book={editBook}
          onOpenChange={(open) => {
            if (!open) setEditBook(null);
          }}
          open
        />
      )}

      <CreateBookOrderDialog
        onCreateBook={addBookToWishlist}
        onOpenChange={changeCreateOrderOpen}
        open={isCreateOrderOpen}
      />

      {manageAction === null ? null : (
        <OrderShipmentActionDialog
          action={manageAction}
          onOpenChange={(open) => {
            if (!open) setManageAction(null);
          }}
        />
      )}

      {cancelBook === null ? null : (
        <CancelDeliveryDialog
          bookId={cancelBook.bookId}
          bookTitle={cancelBook.title}
          deliveryId={cancelBook.id}
          onOpenChange={(open) => {
            if (!open) setCancelBook(null);
          }}
          open
        />
      )}

      {receiveTarget === null ? null : (
        <DeliveryReceiveDialog
          onOpenChange={(open) => {
            if (!open) setReceiveTarget(null);
          }}
          onReceived={clearSelection}
          open
          target={receiveTarget}
        />
      )}
    </>
  );
}

function emptyContent({
  orderablePresence,
  reason,
}: {
  orderablePresence: CollectionPresence;
  reason: EmptyReason;
}): DeliveryContent {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return { kind: "no-results", reason };
    case "contextual":
    case "initial":
    case "neutral":
      return firstOrderContent(orderablePresence);
    default:
      return assertNever(reason);
  }
}

function firstOrderContent(orderablePresence: CollectionPresence): DeliveryContent {
  switch (orderablePresence.kind) {
    case "error":
      return { kind: "library-error", onRetry: orderablePresence.retry };
    case "pending":
      return { kind: "loading" };
    case "ready":
      return orderablePresence.total === 0 ? { kind: "no-orderable" } : { kind: "empty" };
    default:
      return assertNever(orderablePresence);
  }
}

function inTransitContent({
  listState,
  orderablePresence,
  orders,
}: {
  listState: ResolvedContentState;
  orderablePresence: CollectionPresence;
  orders: DeliveryOrderCardModel[];
}): DeliveryContent {
  const { base } = listState;

  switch (base.kind) {
    case "empty":
      return emptyContent({ orderablePresence, reason: base.reason });
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      return { items: orders, kind: "ready" };
    default:
      return assertNever(base);
  }
}

function InTransitHeaderAction({
  onAddOrder,
  onAddToWishlist,
  orderablePresence,
}: {
  onAddOrder: () => void;
  onAddToWishlist: () => void;
  orderablePresence: CollectionPresence;
}) {
  const t = useTranslations("delivery.actions");

  if (orderablePresence.kind === "ready" && orderablePresence.total === 0) {
    return (
      <Button onClick={onAddToWishlist}>
        <UiIcon name="plus" size={16} />
        {t("addToWishlist")}
      </Button>
    );
  }

  const isPending = orderablePresence.kind === "pending";

  return (
    <Button loading={isPending} onClick={onAddOrder}>
      {isPending ? null : <UiIcon name="plus" size={16} />}
      {t("addOrder")}
    </Button>
  );
}
