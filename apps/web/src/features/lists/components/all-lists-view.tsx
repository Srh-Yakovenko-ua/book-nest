"use client";

import type { CustomListCard, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { infiniteScrollStateOf } from "@/hooks/use-infinite-scroll-sentinel";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { ListViewMode } from "../model/lists-query";

import { ListCard } from "./list-card";
import { LIST_CARD_COVERS_ROW } from "./list-card-covers";
import { ListRow } from "./list-row";

const SKELETON_COUNT = 6;

type AllListsViewProps = {
  allShownLabel: string;
  createButtonRef?: Ref<HTMLButtonElement>;
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hasAnyLists: boolean;
  hasNextPage: boolean;
  isError: boolean;
  isFetchingNextPage: boolean;
  isLoadMoreError: boolean;
  isPending: boolean;
  isRefreshing: boolean;
  lists: CustomListCard[];
  loadMoreErrorLabel: string;
  onClearAll: () => void;
  onClearSearch: () => void;
  onCreateList: () => void;
  onDeleteList: (list: CustomListCard) => void;
  onEditList: (list: CustomListCard) => void;
  onLoadMore: () => void;
  onOpenLibrary: Nullable<() => void>;
  onRetry: () => void;
  refetchError: Nullable<RefetchErrorState>;
  sidebar: ReactNode;
  summary: ReactNode;
  toolbar: ReactNode;
  view: ListViewMode;
};

export function AllListsView({
  allShownLabel,
  createButtonRef,
  hasActiveFilters,
  hasActiveSearch,
  hasAnyLists,
  hasNextPage,
  isError,
  isFetchingNextPage,
  isLoadMoreError,
  isPending,
  isRefreshing,
  lists,
  loadMoreErrorLabel,
  onClearAll,
  onClearSearch,
  onCreateList,
  onDeleteList,
  onEditList,
  onLoadMore,
  onOpenLibrary,
  onRetry,
  refetchError,
  sidebar,
  summary,
  toolbar,
  view,
}: AllListsViewProps) {
  const t = useTranslations("lists.catalog");
  const isConfirmedEmpty = !isError && !isPending && !hasAnyLists;
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {isConfirmedEmpty ? null : (
          <Button className="self-start sm:self-auto" onClick={onCreateList} ref={createButtonRef}>
            <UiIcon name="plus" size={16} />
            {t("create")}
          </Button>
        )}
      </header>

      {isConfirmedEmpty ? null : summary}

      {isConfirmedEmpty ? null : toolbar}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("title")}
          </h2>
          <RefetchErrorBanner state={refetchError} />
          <ListsContent
            createButtonRef={createButtonRef}
            hasActiveFilters={hasActiveFilters}
            hasActiveSearch={hasActiveSearch}
            hasAnyLists={hasAnyLists}
            isError={isError}
            isPending={isPending}
            isRefreshing={isRefreshing}
            lists={lists}
            onClearAll={onClearAll}
            onClearSearch={onClearSearch}
            onCreateList={onCreateList}
            onDeleteList={onDeleteList}
            onEditList={onEditList}
            onOpenLibrary={onOpenLibrary}
            onRetry={withRetryFocus(onRetry)}
            retryButtonRef={retryButtonRef}
            view={view}
          />
          {isError || isPending || lists.length === 0 ? null : (
            <div className="flex flex-col items-center gap-2">
              <InfiniteScrollFooter
                allShownLabel={allShownLabel}
                errorLabel={loadMoreErrorLabel}
                onLoadMore={onLoadMore}
                state={infiniteScrollStateOf({
                  hasNextPage,
                  isFetchingNextPage,
                  isFetchNextPageError: isLoadMoreError,
                })}
              />
            </div>
          )}
        </div>
        {isConfirmedEmpty ? null : sidebar}
      </div>
    </div>
  );
}

function ListCardSkeleton() {
  return (
    <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex flex-col gap-1.5 pr-9">
        <Skeleton className="h-[2.625rem] w-4/5 rounded-md" />
        <Skeleton className="h-[2.625rem] w-full rounded-md" />
      </div>
      <div className={LIST_CARD_COVERS_ROW}>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="aspect-[3/4] rounded-md" key={index} />
        ))}
      </div>
      <Skeleton className="h-5 w-2/3" />
    </div>
  );
}

function ListsContent({
  createButtonRef,
  hasActiveFilters,
  hasActiveSearch,
  hasAnyLists,
  isError,
  isPending,
  isRefreshing,
  lists,
  onClearAll,
  onClearSearch,
  onCreateList,
  onDeleteList,
  onEditList,
  onOpenLibrary,
  onRetry,
  retryButtonRef,
  view,
}: {
  createButtonRef?: Ref<HTMLButtonElement>;
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  hasAnyLists: boolean;
  isError: boolean;
  isPending: boolean;
  isRefreshing: boolean;
  lists: CustomListCard[];
  onClearAll: () => void;
  onClearSearch: () => void;
  onCreateList: () => void;
  onDeleteList: (list: CustomListCard) => void;
  onEditList: (list: CustomListCard) => void;
  onOpenLibrary: Nullable<() => void>;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  view: ListViewMode;
}) {
  const t = useTranslations("lists.catalog");
  const tFilters = useTranslations("common.filters");
  const tSearch = useTranslations("common.collection.search");

  if (isError) {
    const errorState: EmptyStateEntry = {
      desc: t("error.description"),
      illu: "error-generic",
      primary: { icon: "refresh", label: t("error.retry") },
      title: t("error.title"),
    };
    return (
      <div aria-live="assertive" role="alert">
        <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
      </div>
    );
  }

  if (isPending) {
    return <ListsGridSkeleton />;
  }

  if (lists.length === 0) {
    if (!hasAnyLists) {
      const emptyState: EmptyStateEntry = {
        desc: t("empty.description"),
        illu: "empty-lists",
        primary: { icon: "plus", label: t("empty.create") },
        secondary:
          onOpenLibrary === null ? undefined : { icon: "book", label: t("empty.secondary") },
        title: t("empty.title"),
      };
      return (
        <EmptyState
          onPrimary={onCreateList}
          onSecondary={onOpenLibrary ?? undefined}
          primaryRef={createButtonRef}
          state={emptyState}
        />
      );
    }
    if (!hasActiveFilters && !hasActiveSearch) return null;
    const noResultsState: EmptyStateEntry = {
      desc: t("noResults.description"),
      illu: "empty-search",
      primary: hasActiveFilters
        ? { icon: "refresh", label: tFilters("clearAll") }
        : { icon: "x", label: tSearch("clear") },
      title: t("noResults.title"),
    };
    return (
      <RefreshingRegion isRefreshing={isRefreshing}>
        <EmptyState
          onPrimary={hasActiveFilters ? onClearAll : onClearSearch}
          state={noResultsState}
        />
      </RefreshingRegion>
    );
  }

  if (view === "list") {
    return (
      <RefreshingRegion className="flex flex-col gap-3" isRefreshing={isRefreshing}>
        {lists.map((list) => (
          <ListRow
            key={list.id}
            list={list}
            onDelete={() => onDeleteList(list)}
            onEdit={() => onEditList(list)}
          />
        ))}
      </RefreshingRegion>
    );
  }

  return (
    <RefreshingRegion
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
      isRefreshing={isRefreshing}
    >
      {lists.map((list) => (
        <ListCard
          key={list.id}
          list={list}
          onDelete={() => onDeleteList(list)}
          onEdit={() => onEditList(list)}
        />
      ))}
    </RefreshingRegion>
  );
}

function ListsGridSkeleton() {
  return (
    <div aria-busy className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <ListCardSkeleton key={index} />
      ))}
    </div>
  );
}
