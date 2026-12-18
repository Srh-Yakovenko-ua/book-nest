"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { EntityUnavailableState } from "@/components/entity-unavailable-state";
import { PageLoadErrorState } from "@/components/page-load-error-state";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { entityAvailabilityOf } from "@/lib/content-state";
import { focusWhenNothingFocused } from "@/lib/focus-on-mount";

import { useGoalDetail } from "../api/use-goal-detail";
import { useGoalsCatalogHref } from "../model/use-goal-catalog-links";
import { GoalDetailsView } from "./goal-details-view";

type GoalDetailsProps = {
  id: string;
};

export function GoalDetails({ id }: GoalDetailsProps) {
  const t = useTranslations("goals.detail");
  const catalogHref = useGoalsCatalogHref();
  const [retriedFirstLoad, setRetriedFirstLoad] = useState(false);
  const { data, error, isLoadingError, isPending, isRefetchError, isRefetching, refetch } =
    useGoalDetail(id);

  if (isPending) {
    return (
      <output aria-busy="true" aria-label={t("loading")} className="flex flex-col gap-6">
        <Skeleton className="h-5 w-40 rounded-md" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-9 w-72 rounded-lg" />
          <Skeleton className="h-5 w-56 rounded-md" />
        </div>
        <Skeleton className="h-28 w-full rounded-xl" />
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton className="h-16 w-full rounded-lg" key={index} />
          ))}
        </div>
      </output>
    );
  }

  if (entityAvailabilityOf({ error, id }) !== "available") {
    return (
      <EntityUnavailableState
        description={t("notFoundDescription")}
        headingLevel={1}
        recoveryHref={catalogHref}
        recoveryLabel={t("backToGoals")}
        title={t("notFoundTitle")}
      />
    );
  }

  if (isLoadingError) {
    return (
      <PageLoadErrorState
        description={t("errorDescription")}
        onRetry={() => {
          setRetriedFirstLoad(true);
          void refetch();
        }}
        recoveryHref={catalogHref}
        recoveryLabel={t("backToGoals")}
        retryButtonRef={retriedFirstLoad ? focusWhenNothingFocused : undefined}
        title={t("errorTitle")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <RefetchErrorBanner
        state={isRefetchError ? { isRetrying: isRefetching, onRetry: () => void refetch() } : null}
      />
      <GoalDetailsView
        goal={data}
        titleRef={retriedFirstLoad ? focusWhenNothingFocused : undefined}
      />
    </div>
  );
}
