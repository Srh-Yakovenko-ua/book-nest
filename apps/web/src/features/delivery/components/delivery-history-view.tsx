"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { PageTabs, pageTabsTriggerId } from "@/components/page-tabs";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Skeleton } from "@/components/ui/skeleton";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { HistoryOrderCardModel } from "../model/history-order-card-model";
import type { DeliveryHistoryTab } from "../model/history-params";

import { DELIVERY_HISTORY_PANEL_ID, DELIVERY_HISTORY_TABS } from "../model/history-params";

export type HistoryContent =
  | { isRefreshing: boolean; items: HistoryOrderCardModel[]; kind: "ready" }
  | { isRefreshing: boolean; kind: "filtered-empty"; reset: "all" | "search" }
  | { kind: "empty" }
  | { kind: "error" }
  | { kind: "loading" };

type DeliveryHistoryViewProps = {
  content: HistoryContent;
  onClearAll: () => void;
  onClearSearch: () => void;
  onGoToInTransit: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onTabChange: (tab: DeliveryHistoryTab) => void;
  pagination: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
  };
  refetchError: Nullable<RefetchErrorState>;
  renderCard: (model: HistoryOrderCardModel) => ReactNode;
  showTabs: boolean;
  showToolbar: boolean;
  sidebar?: ReactNode;
  summary: ReactNode;
  tab: DeliveryHistoryTab;
  toolbar: ReactNode;
};

const SKELETON_COUNT = 4;

export function DeliveryHistoryView({
  content,
  onClearAll,
  onClearSearch,
  onGoToInTransit,
  onLoadMore,
  onRetry,
  onTabChange,
  pagination,
  refetchError,
  renderCard,
  showTabs,
  showToolbar,
  sidebar,
  summary,
  tab,
  toolbar,
}: DeliveryHistoryViewProps) {
  const t = useTranslations("delivery.history");
  const tTabs = useTranslations("delivery.history.tabs");
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>

        {summary}
      </header>

      {showTabs || showToolbar ? (
        <div className="flex flex-col gap-4">
          {showTabs ? (
            <PageTabs
              ariaLabel={tTabs("label")}
              items={DELIVERY_HISTORY_TABS.map((value) => ({ label: tTabs(value), value }))}
              onValueChange={(next) => {
                const match = DELIVERY_HISTORY_TABS.find((value) => value === next);
                if (match !== undefined) onTabChange(match);
              }}
              panelId={DELIVERY_HISTORY_PANEL_ID}
              value={tab}
            />
          ) : null}
          {showToolbar ? toolbar : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
          {...(showTabs
            ? {
                "aria-labelledby": pageTabsTriggerId(DELIVERY_HISTORY_PANEL_ID, tab),
                id: DELIVERY_HISTORY_PANEL_ID,
                role: "tabpanel",
              }
            : {})}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("resultsTitle")}
          </h2>
          <RefetchErrorBanner state={refetchError} />
          <HistoryContentArea
            content={content}
            onClearAll={onClearAll}
            onClearSearch={onClearSearch}
            onGoToInTransit={onGoToInTransit}
            onLoadMore={onLoadMore}
            onRetry={withRetryFocus(onRetry)}
            pagination={pagination}
            renderCard={renderCard}
            retryButtonRef={retryButtonRef}
            tab={tab}
          />
        </div>
        {sidebar}
      </div>
    </div>
  );
}

function HistoryContentArea({
  content,
  onClearAll,
  onClearSearch,
  onGoToInTransit,
  onLoadMore,
  onRetry,
  pagination,
  renderCard,
  retryButtonRef,
  tab,
}: Pick<
  DeliveryHistoryViewProps,
  | "content"
  | "onClearAll"
  | "onClearSearch"
  | "onGoToInTransit"
  | "onLoadMore"
  | "onRetry"
  | "pagination"
  | "renderCard"
  | "tab"
> & { retryButtonRef: Ref<HTMLButtonElement> }) {
  const t = useTranslations("delivery.history");
  const tCommon = useTranslations("common");

  if (content.kind === "error") {
    const errorState: EmptyStateEntry = {
      desc: t("states.error.description"),
      illu: "error-generic",
      primary: { icon: "refresh", label: t("states.error.retry") },
      title: t("states.error.title"),
    };
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
      </div>
    );
  }

  if (content.kind === "loading") {
    return <HistorySkeletonList />;
  }

  if (content.kind === "empty") {
    if (tab === "cancelled") {
      const cancelledState: EmptyStateEntry = {
        desc: t("states.empty.cancelled.description"),
        illu: "empty-delivery",
        title: t("states.empty.cancelled.title"),
      };
      return <EmptyState state={cancelledState} />;
    }

    const receivedState: EmptyStateEntry = {
      desc: t("states.empty.received.description"),
      illu: "empty-purchases",
      primary: { icon: "truck", label: t("states.empty.received.cta") },
      title: t("states.empty.received.title"),
    };
    return <EmptyState onPrimary={onGoToInTransit} state={receivedState} />;
  }

  if (content.kind === "filtered-empty") {
    const filteredState: EmptyStateEntry = {
      desc: t("states.filteredEmpty.description"),
      illu: "empty-search",
      primary: {
        icon: "x",
        label:
          content.reset === "search"
            ? tCommon("collection.search.clear")
            : tCommon("filters.clearAll"),
      },
      title: t("states.filteredEmpty.title"),
    };
    return (
      <RefreshingRegion isRefreshing={content.isRefreshing}>
        <EmptyState
          onPrimary={content.reset === "search" ? onClearSearch : onClearAll}
          state={filteredState}
        />
      </RefreshingRegion>
    );
  }

  const scrollState: InfiniteScrollState = pagination.isFetchNextPageError
    ? "error"
    : pagination.isFetchingNextPage
      ? "loading"
      : pagination.hasNextPage
        ? "idle"
        : "none";

  return (
    <div className="flex flex-col gap-4">
      <RefreshingRegion className="flex flex-col gap-4" isRefreshing={content.isRefreshing}>
        {content.items.map((model) => renderCard(model))}
      </RefreshingRegion>

      <InfiniteScrollFooter
        errorLabel={t("loadMoreError")}
        onLoadMore={onLoadMore}
        retryLabel={t("states.error.retry")}
        state={scrollState}
      />
    </div>
  );
}

function HistorySkeletonList() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-card"
          key={index}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <Skeleton className="size-9 shrink-0 rounded-md" />
              <div className="flex flex-col gap-2 pt-0.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
          <Skeleton className="h-40 w-full rounded-md" />
        </div>
      ))}
    </div>
  );
}
