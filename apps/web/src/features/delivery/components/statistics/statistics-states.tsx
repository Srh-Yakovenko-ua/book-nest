"use client";

import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";

import type { UiIconName } from "@/components/icons";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { bookCreateHref } from "@/features/books/model/book-create-href";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import { useOrderableBooksPresence } from "../../api/use-orderable-books-presence";
import { deliveryCreateOrderHref } from "../../model/create-order-request";

export type StatisticsDataQualityKind = "estimated" | "partial" | "truncated";

export type StatisticsPeriodEmptyKind = "filters" | "period" | "undated";

export type StatisticsSectionStateKind = "empty" | "error" | "insufficient" | "unavailable";

const PERIOD_EMPTY_SCOPE = {
  filters: "filteredEmpty",
  period: "periodEmpty",
  undated: "undatedEmpty",
} as const satisfies Record<StatisticsPeriodEmptyKind, string>;

const QUALITY_ICON: Record<StatisticsDataQualityKind, UiIconName> = {
  estimated: "info",
  partial: "info",
  truncated: "alert-triangle",
};

const QUALITY_TONE: Record<StatisticsDataQualityKind, string> = {
  estimated: "text-muted-foreground",
  partial: "text-muted-foreground",
  truncated: "text-favorite",
};

const SECTION_ICON: Record<StatisticsSectionStateKind, UiIconName> = {
  empty: "inbox",
  error: "alert-circle",
  insufficient: "info",
  unavailable: "alert-circle",
};

const SECTION_TONE: Record<StatisticsSectionStateKind, string> = {
  empty: "text-ink",
  error: "text-favorite",
  insufficient: "text-ink",
  unavailable: "text-favorite",
};

export function StatisticsDataQualityNote({
  children,
  kind,
}: {
  children: ReactNode;
  kind: StatisticsDataQualityKind;
}) {
  return (
    <p className={cn("flex items-start gap-1.5 text-xs", QUALITY_TONE[kind])} role="status">
      <UiIcon aria-hidden className="mt-0.5 shrink-0" name={QUALITY_ICON[kind]} size={13} />
      {children}
    </p>
  );
}

export function StatisticsError({
  onRetry,
  retryButtonRef,
}: {
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("delivery.statistics.states");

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

export function StatisticsNoOrdersEmpty({
  retryButtonRef,
  withRetryFocus,
}: {
  retryButtonRef: Ref<HTMLButtonElement>;
  withRetryFocus: (onRetry: () => void) => () => void;
}) {
  const t = useTranslations("delivery.statistics.states");
  const tDelivery = useTranslations("delivery");
  const router = useRouter();
  const orderablePresence = useOrderableBooksPresence();

  switch (orderablePresence.kind) {
    case "error":
      return (
        <StatisticsError
          onRetry={withRetryFocus(orderablePresence.retry)}
          retryButtonRef={retryButtonRef}
        />
      );
    case "pending":
      return <Skeleton className="h-64 w-full rounded-xl" />;
    case "ready": {
      if (orderablePresence.total === 0) {
        const noOrderable: EmptyStateEntry = {
          desc: tDelivery("states.noOrderable.description"),
          illu: "empty-purchases",
          primary: { icon: "plus", label: tDelivery("actions.addToWishlist") },
          title: tDelivery("states.noOrderable.title"),
        };
        return (
          <EmptyState
            onPrimary={() => router.push(bookCreateHref({ ownershipStatus: "want_to_buy" }))}
            state={noOrderable}
          />
        );
      }

      const onboarding: EmptyStateEntry = {
        desc: t("allTimeEmpty.description"),
        illu: "empty-purchases",
        primary: { icon: "plus", label: t("allTimeEmpty.action") },
        title: t("allTimeEmpty.title"),
      };
      return (
        <EmptyState onPrimary={() => router.push(deliveryCreateOrderHref())} state={onboarding} />
      );
    }
    default:
      return assertNever(orderablePresence);
  }
}

export function StatisticsPeriodEmpty({
  kind,
  onChangePeriod,
  onResetFilters,
  onShowAllTime,
}: {
  kind: StatisticsPeriodEmptyKind;
  onChangePeriod?: () => void;
  onResetFilters: () => void;
  onShowAllTime: () => void;
}) {
  const t = useTranslations("delivery.statistics.states");
  const actionByKind = {
    filters: onResetFilters,
    period: onChangePeriod,
    undated: onShowAllTime,
  } satisfies Record<StatisticsPeriodEmptyKind, (() => void) | undefined>;
  const scope = PERIOD_EMPTY_SCOPE[kind];
  const onAction = actionByKind[kind];

  return (
    <StatisticsSectionState
      action={
        onAction === undefined ? null : (
          <Button onClick={onAction} size="sm" variant="secondary">
            {t(`${scope}.action`)}
          </Button>
        )
      }
      description={t(`${scope}.description`)}
      kind="empty"
      title={t(`${scope}.title`)}
    />
  );
}

export function StatisticsRefreshingNote() {
  const t = useTranslations("delivery.statistics.states");

  return (
    <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
      <Spinner size="sm" />
      {t("refreshing")}
    </p>
  );
}

export function StatisticsSectionState({
  action,
  description,
  kind,
  title,
}: {
  action?: ReactNode;
  description?: string;
  kind: StatisticsSectionStateKind;
  title: string;
}) {
  return (
    <div
      className="flex flex-col items-start gap-1.5 rounded-lg border border-dashed border-border/70 px-3 py-4 text-sm"
      role={kind === "error" || kind === "unavailable" ? "alert" : undefined}
    >
      <span className={cn("flex items-center gap-2 font-medium", SECTION_TONE[kind])}>
        <UiIcon aria-hidden name={SECTION_ICON[kind]} size={15} />
        {title}
      </span>
      {description === undefined ? null : (
        <span className="text-muted-foreground">{description}</span>
      )}
      {action}
    </div>
  );
}

export function StatisticsSkeleton({
  activeAge,
  budget,
}: {
  activeAge: ReactNode;
  budget: ReactNode;
}) {
  const t = useTranslations("delivery.statistics.states");

  return (
    <div aria-busy aria-label={t("loading")} className="flex flex-col gap-6" role="status">
      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
        data-testid="statistics-skeleton-kpi"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-[8.5rem] w-full rounded-xl" key={index} />
        ))}
      </div>
      {budget}
      <div
        className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3"
        data-testid="statistics-skeleton-dynamics"
      >
        <Skeleton className="h-[29rem] w-full rounded-xl lg:col-span-2" />
        <Skeleton className="h-[25rem] w-full rounded-xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" data-testid="statistics-skeleton-calendar" />
      <Skeleton className="h-72 w-full rounded-xl" data-testid="statistics-skeleton-costs" />
      <div
        className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2"
        data-testid="statistics-skeleton-stores"
      >
        <Skeleton className="h-[22rem] w-full rounded-xl" />
        <Skeleton className="h-[22rem] w-full rounded-xl" />
      </div>
      <div
        className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2"
        data-testid="statistics-skeleton-lifecycle"
      >
        <Skeleton className="h-64 w-full rounded-xl" />
        {activeAge}
      </div>
      <div
        className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3"
        data-testid="statistics-skeleton-records"
      >
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl lg:col-span-2" />
      </div>
    </div>
  );
}

export function StatisticsTruncationNotice({
  loadedOrdersCount,
  maxOrders,
}: {
  loadedOrdersCount: number;
  maxOrders: number;
}) {
  const t = useTranslations("delivery.statistics.states");

  return (
    <div
      className="flex items-start gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground"
      role="status"
    >
      <UiIcon
        aria-hidden
        className="mt-0.5 shrink-0 text-favorite"
        name="alert-triangle"
        size={16}
      />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{t("truncated.title")}</span>
        <span className="text-muted-foreground">
          {t("truncated.description", { loaded: loadedOrdersCount, max: maxOrders })}
        </span>
      </span>
    </div>
  );
}
