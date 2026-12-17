"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, Ref, RefObject } from "react";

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
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { GoalsCatalogContent } from "../model/goals-catalog-content";
import type { GoalsStatus, GoalsViewMode } from "../model/goals-query";

import { GoalCatalogCard, GoalCatalogRow } from "./goal-catalog-card";
import { GoalsFirstStepState, ShowUntilFirstStepResolved } from "./goals-first-step-state";

const GOALS_LAYOUT = {
  grid: "grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3",
  list: "flex flex-col gap-3",
  skeletonCount: 6,
} as const;

const FILTERED_EMPTY_TITLE_KEY = {
  active: "filteredEmpty.title",
  archived: "filteredEmpty.titles.archived",
  completed: "filteredEmpty.titles.completed",
  expired: "filteredEmpty.title",
} as const satisfies Record<GoalsStatus, string>;

type GoalsCatalogViewProps = {
  content: GoalsCatalogContent;
  createButtonRef: RefObject<HTMLButtonElement | null>;
  onClearStatus: () => void;
  onCreate: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
  overview: ReactNode;
  refetchError: Nullable<RefetchErrorState>;
  toolbar: ReactNode;
  view: GoalsViewMode;
};

export function GoalsCatalogView({
  content,
  createButtonRef,
  onClearStatus,
  onCreate,
  onLoadMore,
  onRetry,
  overview,
  refetchError,
  toolbar,
  view,
}: GoalsCatalogViewProps) {
  const t = useTranslations("goals.catalog");
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(listHeadingRef);
  const createButton = (
    <Button className="self-start sm:self-auto" onClick={onCreate} ref={createButtonRef}>
      <UiIcon name="plus" size={16} />
      {t("create")}
    </Button>
  );

  function clearStatus() {
    onClearStatus();
    listHeadingRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-tight font-semibold text-ink">
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <HeaderCreateAction content={content}>{createButton}</HeaderCreateAction>
      </header>

      {overview}

      {toolbar}

      <section className={cn("flex min-w-0 flex-col gap-6", RETRY_FOCUS_RING.aroundHiddenHeading)}>
        <h2 className="sr-only" ref={listHeadingRef} tabIndex={-1}>
          {t("listHeading")}
        </h2>
        <RefetchErrorBanner state={refetchError} />
        <GoalsContent
          content={content}
          createButtonRef={createButtonRef}
          onClearStatus={clearStatus}
          onCreate={onCreate}
          onLoadMore={onLoadMore}
          onRetry={withRetryFocus(onRetry)}
          retryButtonRef={retryButtonRef}
          view={view}
          withRetryFocus={withRetryFocus}
        />
      </section>
    </div>
  );
}

function GoalCardSkeleton() {
  return (
    <div className="flex h-full flex-col gap-3.5 rounded-xl border border-border bg-card p-4 shadow-card">
      <Skeleton className="h-6 w-24 rounded-full" />
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-5 w-4/5 rounded-md" />
        <Skeleton className="h-5 w-1/2 rounded-md" />
      </div>
      <GoalProgressSkeleton />
      <Skeleton className="h-6 w-28 rounded-full" />
      <Skeleton className="mt-auto h-5 w-2/3 rounded-md" />
    </div>
  );
}

function GoalProgressSkeleton() {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-4 items-center">
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
      <Skeleton className="h-4 w-1/3 rounded-md" />
    </div>
  );
}

function GoalRowSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-card sm:p-4 md:flex-row md:items-center md:gap-5">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-4 w-3/5 rounded-md" />
        <Skeleton className="h-5 w-2/5 rounded-md" />
      </div>
      <div className="flex flex-col gap-2 md:w-60 md:shrink-0">
        <GoalProgressSkeleton />
        <Skeleton className="h-6 w-28 rounded-full" />
      </div>
      <div className="flex flex-col gap-1 md:w-44 md:shrink-0">
        <Skeleton className="h-5 w-1/2 rounded-md md:w-32" />
        <Skeleton className="hidden h-5 w-24 rounded-md md:block" />
      </div>
    </div>
  );
}

function GoalsContent({
  content,
  createButtonRef,
  onClearStatus,
  onCreate,
  onLoadMore,
  onRetry,
  retryButtonRef,
  view,
  withRetryFocus,
}: Omit<GoalsCatalogViewProps, "overview" | "refetchError" | "toolbar"> & {
  retryButtonRef: Ref<HTMLButtonElement>;
  withRetryFocus: (onRetry: () => void) => () => void;
}) {
  const t = useTranslations("goals.catalog");

  switch (content.kind) {
    case "empty":
      return (
        <GoalsFirstStepState
          createButtonRef={createButtonRef}
          onCreate={onCreate}
          pendingFallback={<GoalsSkeleton view={view} />}
          retryButtonRef={retryButtonRef}
          withRetryFocus={withRetryFocus}
        />
      );
    case "error": {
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
    case "filtered-empty": {
      const filteredState: EmptyStateEntry = {
        desc: t("filteredEmpty.description"),
        illu: "empty-search",
        illuSize: "xs",
        layout: "inline",
        primary: { icon: "x", label: t("filteredEmpty.showAll") },
        title: t(FILTERED_EMPTY_TITLE_KEY[content.status]),
      };
      return <EmptyState onPrimary={onClearStatus} state={filteredState} />;
    }
    case "goals":
      return (
        <>
          <RefreshingRegion
            className={GOALS_LAYOUT[view]}
            isRefreshing={content.activity.update === "updating-criteria"}
          >
            {content.goals.map((goal) =>
              view === "list" ? (
                <GoalCatalogRow goal={goal} key={goal.id} />
              ) : (
                <GoalCatalogCard goal={goal} key={goal.id} />
              ),
            )}
          </RefreshingRegion>
          <InfiniteScrollFooter
            allShownLabel={content.activity.allShown ? t("allShown") : undefined}
            autoLoad={content.activity.canLoadMore}
            errorLabel={t("loadMoreError")}
            onLoadMore={onLoadMore}
            state={content.activity.pagination}
          />
        </>
      );
    case "loading":
      return <GoalsSkeleton view={view} />;
    case "no-goals-filtered": {
      const noGoalsState: EmptyStateEntry = {
        desc: t("noGoalsFiltered.description"),
        illu: "reading-goals/goal-first-goal-empty-state",
        illuSize: "lg",
        primary: { icon: "arrow-right", label: t("filteredEmpty.showAll") },
        title: t(FILTERED_EMPTY_TITLE_KEY[content.status]),
      };
      return <EmptyState onPrimary={onClearStatus} state={noGoalsState} />;
    }
    default:
      return assertNever(content);
  }
}

function GoalsSkeleton({ view }: { view: GoalsViewMode }) {
  return (
    <div aria-busy className={GOALS_LAYOUT[view]}>
      {Array.from({ length: GOALS_LAYOUT.skeletonCount }, (_, index) =>
        view === "list" ? <GoalRowSkeleton key={index} /> : <GoalCardSkeleton key={index} />,
      )}
    </div>
  );
}

function HeaderCreateAction({
  children,
  content,
}: {
  children: ReactNode;
  content: GoalsCatalogContent;
}) {
  if (content.kind === "empty") {
    return <ShowUntilFirstStepResolved>{children}</ShowUntilFirstStepResolved>;
  }
  return children;
}
