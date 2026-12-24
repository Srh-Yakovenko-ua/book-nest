"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { CollectionToolbarSkeleton } from "@/components/catalog/collection-toolbar-skeleton";
import { EntityUnavailableState } from "@/components/entity-unavailable-state";
import { UiIcon } from "@/components/icons";
import { Illustration } from "@/components/illustration";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUnreadBookSave } from "@/features/books";
import { useRouter } from "@/i18n/navigation";
import { entityAvailabilityOf } from "@/lib/content-state";
import { focusOnMount } from "@/lib/focus-on-mount";
import { infiniteScrollStateOf } from "@/lib/infinite-scroll-state";

import { listKeys } from "../api/list-keys";
import { useListDetail } from "../api/use-list-detail";
import { useListHeadingFocusStore } from "../model/list-heading-focus-store";
import { LIST_QUICK_FILTER_KEYS } from "../model/list-quick-filters";
import { useListDetailQuery } from "../model/use-list-detail-query";
import { ListDetailsView } from "./list-details-view";
import { ListSelectionProvider } from "./list-selection-provider";

type ListDetailsProps = {
  id: string;
};

export function ListDetails({ id }: ListDetailsProps) {
  return (
    <ListSelectionProvider listId={id}>
      <ListDetailsContent id={id} />
    </ListSelectionProvider>
  );
}

function ListDetailsContent({ id }: ListDetailsProps) {
  const t = useTranslations("lists.details.states");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { params } = useListDetailQuery();
  const [retriedFirstLoad, setRetriedFirstLoad] = useState(false);
  const isHeadingFocusRequested = useListHeadingFocusStore((state) => state.listId === id);
  const clearHeadingFocusRequest = useListHeadingFocusStore((state) => state.clear);

  const shouldFocusTitle = retriedFirstLoad || isHeadingFocusRequested;

  function focusTitle(element: Nullable<HTMLHeadingElement>) {
    if (element === null) return;
    element.focus();
    if (isHeadingFocusRequested) clearHeadingFocusRequest();
  }

  const {
    data,
    dataUpdatedAt,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    isLoadingError,
    isPending,
    isPlaceholderData,
    isRefetchError,
    isRefetching,
    refetch,
  } = useListDetail(id, params);
  const hasUnreadSave = useUnreadBookSave({
    mutationKeys: [listKeys.move(id)],
    read: { dataUpdatedAt, isRefetchError },
  });

  if (isPending) {
    return (
      <div aria-busy className="flex flex-col gap-6 lg:gap-8">
        <Skeleton className="h-6 w-40 rounded-md" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-9 w-64 rounded-lg" />
          <Skeleton className="h-5 w-full max-w-xl rounded-md" />
          <Skeleton className="h-4 w-48 rounded-md" />
        </div>
        <CollectionToolbarSkeleton
          actions={1}
          filters
          quickFilters={LIST_QUICK_FILTER_KEYS.length}
          results
          search
          sort
          variant="detail"
          view
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton className="h-44 w-full rounded-xl" key={index} />
          ))}
        </div>
      </div>
    );
  }

  if (entityAvailabilityOf({ error, id }) !== "available") {
    return (
      <EntityUnavailableState
        description={t("notFoundDescription")}
        headingLevel={1}
        recoveryHref="/lists"
        recoveryLabel={t("back")}
        title={t("notFoundTitle")}
      />
    );
  }

  if (isLoadingError) {
    return (
      <div
        className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-16 text-center motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
        role="alert"
      >
        <Illustration name="error-generic" size="sm" />
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-xl font-medium text-ink">{t("errorTitle")}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{t("errorDescription")}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              setRetriedFirstLoad(true);
              void refetch();
            }}
            ref={retriedFirstLoad ? focusOnMount : undefined}
          >
            <UiIcon name="refresh" size={16} />
            {tCommon("retry")}
          </Button>
          <Button onClick={() => router.push("/lists")} variant="secondary">
            <UiIcon name="arrow-left" size={16} />
            {t("back")}
          </Button>
        </div>
      </div>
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
      <ListDetailsView
        id={id}
        isFetching={isFetching}
        isRefreshing={isPlaceholderData}
        loadMoreState={infiniteScrollStateOf({
          hasNextPage,
          isFetchingNextPage,
          isFetchNextPageError,
        })}
        onLoadMore={() => {
          void fetchNextPage();
        }}
        pages={data?.pages ?? []}
        titleRef={shouldFocusTitle ? focusTitle : undefined}
      />
    </div>
  );
}
