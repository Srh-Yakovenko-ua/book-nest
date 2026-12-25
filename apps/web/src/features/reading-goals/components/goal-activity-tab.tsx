"use client";

import type { Nullable, ReadingGoalActivityView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { EmptyStateEntry } from "@/lib/empty-states";

import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { assertNever } from "@/lib/assert-never";
import { contentResultsStatus } from "@/lib/collection-results";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { GoalCursorContent } from "../model/goal-cursor-content";
import type { GoalActivityType } from "../model/goal-detail-query";

import { useGoalActivity } from "../api/use-goal-activity";
import { goalCursorCounts, resolveGoalCursorContent } from "../model/goal-cursor-content";
import { GOAL_DETAIL_QUERY } from "../model/goal-detail-query";
import { GoalActivityTimeline, GoalActivityTimelineSkeleton } from "./goal-activity-timeline";

const GOAL_ACTIVITY_TAB = {
  allTypes: "all",
} as const;

type GoalActivityContentProps = {
  content: GoalCursorContent<ReadingGoalActivityView>;
  isFiltered: boolean;
  onLoadMore: () => void;
  onRefetch: () => void;
  onResetType: () => void;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
};

type GoalActivityTabProps = {
  activityType: Nullable<GoalActivityType>;
  focusListOnMount: boolean;
  goalId: string;
  onActivityTypeChange: (activityType: Nullable<GoalActivityType>) => void;
};

export function GoalActivityTab({
  activityType,
  focusListOnMount,
  goalId,
  onActivityTypeChange,
}: GoalActivityTabProps) {
  const t = useTranslations("goals.detail.activity");
  const tType = useTranslations("goals.activityType");
  const tCommon = useTranslations("common");
  const activity = useGoalActivity({ activityType, goalId });
  const listRegionRef = useRef<HTMLElement>(null);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(listRegionRef);
  const [attachListRegion] = useState(() => (element: Nullable<HTMLElement>) => {
    listRegionRef.current = element;
    if (focusListOnMount) element?.focus();
  });

  const content = resolveGoalCursorContent({ hasFilters: activityType !== null, query: activity });
  const { shown } = content;

  function countLabel(count: number) {
    return shown.kind === "complete"
      ? t("results.total", { count })
      : tCommon("contentState.shown", { count });
  }

  function loadNextPage() {
    if (content.state.activity.canLoadMore) void activity.fetchNextPage();
  }

  return (
    <div className="flex flex-col gap-4">
      <CollectionToolbar
        filters={
          <div className="w-full sm:w-72">
            <Select
              onValueChange={(next) =>
                onActivityTypeChange(
                  GOAL_DETAIL_QUERY.activityTypeOptions.find((type) => type === next) ?? null,
                )
              }
              value={activityType ?? GOAL_ACTIVITY_TAB.allTypes}
            >
              <SelectTrigger
                aria-label={t("filterLabel")}
                className="w-full"
                clearLabel={tCommon("clear")}
                isClearable={activityType !== null}
                onClear={() => onActivityTypeChange(null)}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={GOAL_ACTIVITY_TAB.allTypes}>{t("allTypes")}</SelectItem>
                {GOAL_DETAIL_QUERY.activityTypeOptions.map((type) => (
                  <SelectItem key={type} value={type}>
                    {tType(type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
        results={
          <CollectionResultsStatus
            counts={goalCursorCounts(shown)}
            hasCriteria={activityType !== null}
            labels={{
              found: countLabel,
              foundPartial: ({ loaded }) => countLabel(loaded),
              partial: ({ loaded }) => countLabel(loaded),
              total: countLabel,
            }}
            status={contentResultsStatus(content.state)}
          />
        }
        variant="compact"
      />

      <section
        aria-label={t("listLabel")}
        className={cn("flex min-w-0 flex-col gap-4", RETRY_FOCUS_RING.onTarget)}
        ref={attachListRegion}
        tabIndex={-1}
      >
        <GoalActivityContent
          content={content}
          isFiltered={activityType !== null}
          onLoadMore={loadNextPage}
          onRefetch={() => void activity.refetch()}
          onResetType={() => onActivityTypeChange(null)}
          onRetry={withRetryFocus(() => void activity.refetch())}
          retryButtonRef={retryButtonRef}
        />
      </section>
    </div>
  );
}

function GoalActivityContent({
  content,
  isFiltered,
  onLoadMore,
  onRefetch,
  onResetType,
  onRetry,
  retryButtonRef,
}: GoalActivityContentProps) {
  const t = useTranslations("goals.detail.activity");
  const { activity, base } = content.state;
  const refetchError = (
    <RefetchErrorBanner
      state={
        activity.refetchFailed
          ? { isRetrying: activity.update === "refreshing", onRetry: onRefetch }
          : null
      }
    />
  );

  switch (base.kind) {
    case "empty": {
      if (isFiltered) {
        const filteredState: EmptyStateEntry = {
          desc: t("filteredEmpty.description"),
          illu: "empty-search",
          illuSize: "sm",
          primary: { icon: "x", label: t("filteredEmpty.showAll") },
          title: t("filteredEmpty.title"),
        };
        return (
          <>
            {refetchError}
            <EmptyState onPrimary={onResetType} place="section" state={filteredState} />
          </>
        );
      }
      const emptyState: EmptyStateEntry = {
        desc: t("empty.description"),
        illu: "empty-notes",
        illuSize: "sm",
        title: t("empty.title"),
      };
      return (
        <>
          {refetchError}
          <EmptyState place="section" state={emptyState} />
        </>
      );
    }
    case "error":
    case "restricted":
    case "unavailable": {
      const errorState: EmptyStateEntry = {
        desc: t("error.description"),
        illu: "error-generic",
        illuSize: "sm",
        primary: { icon: "refresh", label: t("error.retry") },
        title: t("error.title"),
      };
      return (
        <div aria-live="assertive" role="alert">
          <EmptyState
            onPrimary={onRetry}
            place="section"
            primaryRef={retryButtonRef}
            state={errorState}
          />
        </div>
      );
    }
    case "loading":
      return <GoalActivityTimelineSkeleton />;
    case "ready":
      return (
        <>
          {refetchError}
          <GoalActivityTimeline items={content.items} />
          <InfiniteScrollFooter
            autoLoad={activity.canLoadMore}
            errorLabel={t("loadMoreError")}
            onLoadMore={onLoadMore}
            state={activity.pagination}
          />
        </>
      );
    default:
      return assertNever(base);
  }
}
