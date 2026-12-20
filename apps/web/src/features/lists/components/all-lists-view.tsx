"use client";

import type { CustomListCard, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { ContentActivity, ContentBase, ResolvedContentState } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { ListViewMode } from "../model/lists-query";

import { listsCollectionArrival } from "../model/lists-collection-arrival";
import { ListCard } from "./list-card";
import { LIST_CARD_COVERS_ROW } from "./list-card-covers";
import { ListRow } from "./list-row";
import { ListsEmptyState } from "./lists-empty-state";

const SKELETON_COUNT = 6;

const LISTS_LAYOUT = {
  grid: "grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3",
  list: "flex flex-col gap-3",
} as const satisfies Record<ListViewMode, string>;

type AllListsViewProps = {
  allShownLabel: string;
  createButtonRef?: Ref<HTMLButtonElement>;
  lists: CustomListCard[];
  listState: ResolvedContentState;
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
  showMetrics: boolean;
  showTools: boolean;
  sidebar: ReactNode;
  summary: ReactNode;
  toolbar: ReactNode;
  view: ListViewMode;
};

type ListsContentProps = {
  activity: ContentActivity;
  allShownLabel: string;
  base: ContentBase;
  createButtonRef?: Ref<HTMLButtonElement>;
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
  retryButtonRef: Ref<HTMLButtonElement>;
  view: ListViewMode;
};

export function AllListsView({
  allShownLabel,
  createButtonRef,
  lists,
  listState,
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
  showMetrics,
  showTools,
  sidebar,
  summary,
  toolbar,
  view,
}: AllListsViewProps) {
  const t = useTranslations("lists.catalog");
  const { base } = listState;
  const showsFirstListState = base.kind === "empty" && base.reason === "initial";
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(resultsHeadingRef);

  useEffect(() => {
    if (listsCollectionArrival.consumeHeadingFocus()) resultsHeadingRef.current?.focus();
  }, []);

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
        {showsFirstListState ? null : (
          <Button className="self-start sm:self-auto" onClick={onCreateList} ref={createButtonRef}>
            <UiIcon name="plus" size={16} />
            {t("create")}
          </Button>
        )}
      </header>

      {showMetrics ? summary : null}

      {showTools ? toolbar : null}

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-6">
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}
        >
          <h2 className="sr-only" ref={resultsHeadingRef} tabIndex={-1}>
            {t("title")}
          </h2>
          <RefetchErrorBanner state={refetchError} />
          <ListsContent
            activity={listState.activity}
            allShownLabel={allShownLabel}
            base={base}
            createButtonRef={showsFirstListState ? createButtonRef : undefined}
            lists={lists}
            loadMoreErrorLabel={loadMoreErrorLabel}
            onClearAll={onClearAll}
            onClearSearch={onClearSearch}
            onCreateList={onCreateList}
            onDeleteList={onDeleteList}
            onEditList={onEditList}
            onLoadMore={onLoadMore}
            onOpenLibrary={onOpenLibrary}
            onRetry={withRetryFocus(onRetry)}
            retryButtonRef={retryButtonRef}
            view={view}
          />
        </div>
        {showMetrics ? sidebar : null}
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

function ListRowSkeleton() {
  return (
    <div className="flex min-h-26 items-stretch gap-3.5 rounded-xl border border-border bg-card p-3 shadow-card">
      <div className="flex h-16 w-52 shrink-0 items-center gap-1.5 self-center">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="aspect-3/4 h-full rounded-md" key={index} />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-3 w-4/5" />
      </div>
    </div>
  );
}

function ListsContent({
  activity,
  allShownLabel,
  base,
  createButtonRef,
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
  retryButtonRef,
  view,
}: ListsContentProps) {
  const t = useTranslations("lists.catalog");

  switch (base.kind) {
    case "empty":
      return (
        <ListsEmptyState
          createButtonRef={createButtonRef}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onCreateList={onCreateList}
          onOpenLibrary={onOpenLibrary}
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
      return <ListsSkeleton view={view} />;
    case "ready":
      return (
        <>
          <RefreshingRegion
            className={LISTS_LAYOUT[view]}
            isRefreshing={activity.update === "updating-criteria"}
          >
            {lists.map((list) =>
              view === "list" ? (
                <ListRow
                  key={list.id}
                  list={list}
                  onDelete={() => onDeleteList(list)}
                  onEdit={() => onEditList(list)}
                />
              ) : (
                <ListCard
                  key={list.id}
                  list={list}
                  onDelete={() => onDeleteList(list)}
                  onEdit={() => onEditList(list)}
                />
              ),
            )}
          </RefreshingRegion>
          <div className="flex flex-col items-center gap-2">
            <InfiniteScrollFooter
              allShownLabel={activity.allShown ? allShownLabel : undefined}
              autoLoad={activity.canLoadMore}
              errorLabel={loadMoreErrorLabel}
              onLoadMore={onLoadMore}
              state={activity.pagination}
            />
          </div>
        </>
      );
    default:
      return assertNever(base);
  }
}

function ListsSkeleton({ view }: { view: ListViewMode }) {
  return (
    <div aria-busy className={LISTS_LAYOUT[view]}>
      {Array.from({ length: SKELETON_COUNT }, (_, index) =>
        view === "list" ? <ListRowSkeleton key={index} /> : <ListCardSkeleton key={index} />,
      )}
    </div>
  );
}
