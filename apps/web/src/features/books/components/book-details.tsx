"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { EntityUnavailableState } from "@/components/entity-unavailable-state";
import { UiIcon } from "@/components/icons";
import { Illustration } from "@/components/illustration";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "@/i18n/navigation";
import { entityAvailabilityOf } from "@/lib/content-state";
import { focusOnMount } from "@/lib/focus-on-mount";

import { useBook } from "../api/use-book";
import { useUnreadBookSave } from "../api/use-unread-book-save";
import { BookDetailsView } from "./book-details-view";

type BookDetailsProps = {
  id: string;
};

export function BookDetails({ id }: BookDetailsProps) {
  const t = useTranslations("books.details");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [retriedFirstLoad, setRetriedFirstLoad] = useState(false);
  const {
    data: book,
    dataUpdatedAt,
    error,
    isLoadingError,
    isPending,
    isRefetchError,
    isRefetching,
    refetch,
  } = useBook(id);
  const hasUnreadSave = useUnreadBookSave({ bookId: id, read: { dataUpdatedAt, isRefetchError } });

  if (isPending) {
    return (
      <output
        aria-busy="true"
        aria-label={t("states.loading")}
        className="flex flex-col gap-6 lg:gap-8"
      >
        <Skeleton className="h-64 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="flex flex-col gap-6">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
          <div className="flex flex-col gap-6">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
      </output>
    );
  }

  if (entityAvailabilityOf({ error, id }) !== "available") {
    return (
      <EntityUnavailableState
        description={t("states.notFoundDescription")}
        headingLevel={1}
        recoveryHref="/books"
        recoveryLabel={t("backToLibrary")}
        title={t("states.notFoundTitle")}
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
          <h1 className="font-heading text-xl font-medium text-ink">{t("states.errorTitle")}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("states.errorDescription")}
          </p>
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
          <Button onClick={() => router.push("/books")} variant="secondary">
            <UiIcon name="arrow-left" size={16} />
            {t("backToLibrary")}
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
      <BookDetailsView book={book} titleRef={retriedFirstLoad ? focusOnMount : undefined} />
    </div>
  );
}
