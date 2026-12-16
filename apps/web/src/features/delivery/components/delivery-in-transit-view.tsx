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
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { DeliveryOrderCardModel } from "../model/order-card-model";

export type DeliveryContent =
  | { isRefreshing: boolean; items: DeliveryOrderCardModel[]; kind: "ready" }
  | { isRefreshing: boolean; kind: "filtered-empty"; reset: "all" | "search" }
  | { kind: "empty" }
  | { kind: "error" }
  | { kind: "library-error"; onRetry: () => void }
  | { kind: "loading" }
  | { kind: "no-orderable" };

type DeliveryInTransitViewProps = {
  bulkBar?: ReactNode;
  content: DeliveryContent;
  headerActions?: ReactNode;
  onAddToWishlist: () => void;
  onClearAll: () => void;
  onClearSearch: () => void;
  onGoToBooksToBuy: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  pagination: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
  };
  refetchError: Nullable<RefetchErrorState>;
  renderCard: (model: DeliveryOrderCardModel) => ReactNode;
  selectAll?: { checked: "indeterminate" | boolean; count: number; onToggle: () => void };
  showToolbar: boolean;
  sidebar?: ReactNode;
  summary: ReactNode;
  toolbar: ReactNode;
};

const SKELETON_COUNT = 3;

export function DeliveryInTransitView({
  bulkBar,
  content,
  headerActions,
  onAddToWishlist,
  onClearAll,
  onClearSearch,
  onGoToBooksToBuy,
  onLoadMore,
  onRetry,
  pagination,
  refetchError,
  renderCard,
  selectAll,
  showToolbar,
  sidebar,
  summary,
  toolbar,
}: DeliveryInTransitViewProps) {
  const t = useTranslations("delivery");
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
                {t("title")}
              </h1>
              <TitleLeaf />
            </div>
            <p className="max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
          {headerActions ? <div className="flex shrink-0 gap-2">{headerActions}</div> : null}
        </div>

        {summary}
      </header>

      {showToolbar ? toolbar : null}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("resultsTitle")}
          </h2>
          <RefetchErrorBanner state={refetchError} />
          <DeliveryContentArea
            content={
              content.kind === "library-error"
                ? { kind: "library-error", onRetry: withRetryFocus(content.onRetry) }
                : content
            }
            onAddToWishlist={onAddToWishlist}
            onClearAll={onClearAll}
            onClearSearch={onClearSearch}
            onGoToBooksToBuy={onGoToBooksToBuy}
            onLoadMore={onLoadMore}
            onRetry={withRetryFocus(onRetry)}
            pagination={pagination}
            renderCard={renderCard}
            retryButtonRef={retryButtonRef}
            selectAll={selectAll}
          />
        </div>
        {sidebar}
      </div>

      {bulkBar}
    </div>
  );
}

function DeliveryContentArea({
  content,
  onAddToWishlist,
  onClearAll,
  onClearSearch,
  onGoToBooksToBuy,
  onLoadMore,
  onRetry,
  pagination,
  renderCard,
  retryButtonRef,
  selectAll,
}: Pick<
  DeliveryInTransitViewProps,
  | "content"
  | "onAddToWishlist"
  | "onClearAll"
  | "onClearSearch"
  | "onGoToBooksToBuy"
  | "onLoadMore"
  | "onRetry"
  | "pagination"
  | "renderCard"
  | "selectAll"
> & { retryButtonRef: Ref<HTMLButtonElement> }) {
  const t = useTranslations("delivery");
  const tCommon = useTranslations("common");

  if (content.kind === "error" || content.kind === "library-error") {
    const errorState: EmptyStateEntry = {
      desc: t("states.error.description"),
      illu: "error-generic",
      primary: { icon: "refresh", label: t("states.error.retry") },
      title: t("states.error.title"),
    };
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState
          onPrimary={content.kind === "library-error" ? content.onRetry : onRetry}
          primaryRef={retryButtonRef}
          state={errorState}
        />
      </div>
    );
  }

  if (content.kind === "loading") {
    return <DeliverySkeletonList />;
  }

  if (content.kind === "empty") {
    const emptyState: EmptyStateEntry = {
      desc: t("states.empty.description"),
      illu: "empty-delivery",
      primary: { icon: "cart", label: t("states.empty.cta") },
      title: t("states.empty.title"),
    };
    return <EmptyState onPrimary={onGoToBooksToBuy} state={emptyState} />;
  }

  if (content.kind === "no-orderable") {
    const noOrderableState: EmptyStateEntry = {
      desc: t("states.noOrderable.description"),
      illu: "empty-delivery",
      primary: { icon: "plus", label: t("actions.addToWishlist") },
      title: t("states.noOrderable.title"),
    };
    return <EmptyState onPrimary={onAddToWishlist} state={noOrderableState} />;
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
      {selectAll ? (
        <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-muted-foreground">
          <Checkbox checked={selectAll.checked} onCheckedChange={selectAll.onToggle} />
          {t("bulk.selectAllVisible", { count: selectAll.count })}
        </label>
      ) : null}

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

function DeliverySkeletonList() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-card"
          key={index}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-md" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-40" />
              </div>
            </div>
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary/40 p-3.5">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}
