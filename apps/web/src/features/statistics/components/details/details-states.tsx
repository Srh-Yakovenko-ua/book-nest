"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { ContentActivity } from "@/lib/content-state";
import type { InfiniteScrollState } from "@/lib/infinite-scroll-state";

import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";
import { focusOnMount } from "@/lib/focus-on-mount";

import { StatisticsSectionState } from "../statistics-states";

type DetailsListShape = "activity" | "reads";

const DETAILS_SKELETON = {
  rows: 3,
  stats: 3,
} as const;

export function DetailsError({ onRetry, title }: { onRetry: () => void; title: string }) {
  const t = useTranslations("statistics.details.bucket");

  return (
    <StatisticsSectionState
      action={
        <button
          className="cursor-pointer text-xs font-medium text-primary underline"
          onClick={onRetry}
          type="button"
        >
          {t("retry")}
        </button>
      }
      kind="error"
      title={title}
    />
  );
}

export function DetailsLoading({ label, shape }: { label: string; shape: DetailsListShape }) {
  return (
    <output aria-busy="true" aria-label={label} className="flex flex-col gap-2">
      {shape === "activity" ? (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: DETAILS_SKELETON.stats }, (_, index) => (
            <Skeleton className="h-15 w-full rounded-lg" key={index} />
          ))}
        </div>
      ) : (
        <Skeleton className="h-4 w-32 rounded-md" />
      )}
      {Array.from({ length: DETAILS_SKELETON.rows }, (_, index) => (
        <div className="flex items-center gap-3 p-1" key={index}>
          <Skeleton className="aspect-2/3 w-9 shrink-0 rounded-md" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-3/4 rounded-md" />
            <Skeleton className="h-3 w-1/3 rounded-md" />
          </div>
        </div>
      ))}
    </output>
  );
}

export function DetailsRefetchError({
  activity,
  onRetry,
}: {
  activity: ContentActivity;
  onRetry: () => void;
}) {
  return (
    <RefetchErrorBanner
      className="py-1.5 text-xs"
      state={
        activity.refetchFailed ? { isRetrying: activity.update === "refreshing", onRetry } : null
      }
    />
  );
}

export function LoadMore({
  onLoadMore,
  state,
}: {
  onLoadMore: () => void;
  state: InfiniteScrollState;
}): ReactNode {
  const t = useTranslations("statistics.details.bucket");
  const tContent = useTranslations("common.contentState");

  switch (state) {
    case "error":
      return (
        <div className="flex flex-col items-start gap-1.5" role="alert">
          <p className="text-xs text-error">{tContent("loadMoreError")}</p>
          <Button onClick={onLoadMore} ref={focusOnMount} size="sm" variant="secondary">
            <UiIcon name="refresh" size={14} />
            {t("retry")}
          </Button>
        </div>
      );
    case "idle":
    case "loading":
      return (
        <Button
          aria-disabled={state === "loading"}
          className="self-start aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onClick={() => {
            if (state === "idle") onLoadMore();
          }}
          size="sm"
          variant="secondary"
        >
          {t("loadMore")}
        </Button>
      );
    case "none":
      return null;
    default:
      return assertNever(state);
  }
}
