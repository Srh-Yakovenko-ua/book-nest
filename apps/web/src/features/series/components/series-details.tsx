"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { EntityUnavailableState } from "@/components/entity-unavailable-state";
import { PageLoadErrorState } from "@/components/page-load-error-state";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { useUnreadBookSave } from "@/features/books/api/use-unread-book-save";
import { useUnreadSave } from "@/hooks/use-unread-save";
import { entityAvailabilityOf } from "@/lib/content-state";
import { focusWhenNothingFocused } from "@/lib/focus-on-mount";

import { seriesWriteKeys } from "../api/series-keys";
import { useSeriesDetails } from "../api/use-series-details";
import { SeriesDetailsView } from "./series-details-view";

type SeriesDetailsProps = {
  id: string;
};

export function SeriesDetails({ id }: SeriesDetailsProps) {
  const t = useTranslations("series.details.states");
  const [retriedFirstLoad, setRetriedFirstLoad] = useState(false);
  const {
    data: details,
    dataUpdatedAt,
    error,
    isLoadingError,
    isPending,
    isRefetchError,
    isRefetching,
    refetch,
  } = useSeriesDetails(id);
  const read = { dataUpdatedAt, isRefetchError };
  const hasUnreadSeriesSave = useUnreadSave({ mutationKeys: [seriesWriteKeys.one(id)], read });
  const hasUnreadBookSave = useUnreadBookSave({
    read,
    series: { bookIds: details?.books.map((book) => book.id) ?? [], id },
  });
  const hasUnreadSave = hasUnreadSeriesSave || hasUnreadBookSave;

  if (isPending) {
    return (
      <output
        aria-busy="true"
        aria-label={t("loading")}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-8"
      >
        <div className="flex flex-col gap-4">
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-9 w-56 rounded-lg" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
        <div className="hidden flex-col gap-6 lg:flex">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-52 w-full rounded-xl" />
        </div>
      </output>
    );
  }

  if (entityAvailabilityOf({ error, id }) !== "available") {
    return (
      <EntityUnavailableState
        description={t("notFoundDescription")}
        headingLevel={1}
        recoveryHref="/series"
        recoveryLabel={t("back")}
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
        recoveryHref="/series"
        recoveryLabel={t("back")}
        retryButtonRef={retriedFirstLoad ? focusWhenNothingFocused : undefined}
        title={t("errorTitle")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <RefetchErrorBanner
        state={
          isRefetchError
            ? { hasUnreadSave, isRetrying: isRefetching, onRetry: () => void refetch() }
            : null
        }
      />
      <SeriesDetailsView
        details={details}
        titleRef={retriedFirstLoad ? focusWhenNothingFocused : undefined}
      />
    </div>
  );
}
