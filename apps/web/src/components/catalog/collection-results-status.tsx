"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { Spinner } from "@/components/spinner";
import { assertNever } from "@/lib/assert-never";

export type CollectionResultCounts = {
  baseTotal?: number;
  filteredTotal?: number;
  loadedCount?: number;
};

export type CollectionResultsLabels = {
  found: (count: number) => string;
  foundPartial: (value: LoadedOfTotal) => string;
  partial: (value: LoadedOfTotal) => string;
  total: (count: number) => string;
};

type CollectionResultsStatusProps = {
  action?: ReactNode;
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  labels: CollectionResultsLabels;
  secondaryStatus?: ReactNode;
  status: CollectionResultsStatusKind;
};

type LoadedOfTotal = { loaded: number; total: number };

type ResultsTextInput = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  labels: CollectionResultsLabels;
  status: CollectionResultsStatusKind;
  statusLabels: StatusLabels;
};

type StatusLabels = {
  empty: string;
  loading: string;
  paused: string;
  updating: string;
};

export function CollectionResultsStatus({
  action,
  counts,
  hasCriteria,
  labels,
  secondaryStatus,
  status,
}: CollectionResultsStatusProps) {
  const t = useTranslations("common.collection.results");
  const tContentState = useTranslations("common.contentState");
  const text = resultsText({
    counts,
    hasCriteria,
    labels,
    status,
    statusLabels: {
      empty: t("empty"),
      loading: t("loading"),
      paused: tContentState("paused"),
      updating: t("updating"),
    },
  });

  return (
    <div
      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground tabular-nums has-[>[data-slot=collection-results-live]:empty:only-child]:sr-only"
      data-slot="collection-results-status"
    >
      <div
        aria-busy={status === "refreshing" || undefined}
        aria-live="polite"
        className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
        data-slot="collection-results-live"
        role="status"
      >
        {text === null ? null : <span>{text}</span>}
        {secondaryStatus}
        {status === "refreshing" ? <Spinner size="sm" /> : null}
      </div>
      {action}
    </div>
  );
}

function foundText({
  counts: { filteredTotal, loadedCount },
  emptyLabel,
  labels,
}: {
  counts: CollectionResultCounts;
  emptyLabel: string;
  labels: CollectionResultsLabels;
}): Nullable<string> {
  if (filteredTotal === 0) return emptyLabel;
  if (filteredTotal === undefined) {
    if (loadedCount === 0) return emptyLabel;
    return loadedCount === undefined ? null : labels.total(loadedCount);
  }
  return loadedCount !== undefined && loadedCount < filteredTotal
    ? labels.foundPartial({ loaded: loadedCount, total: filteredTotal })
    : labels.found(filteredTotal);
}

function resultsText({
  counts,
  hasCriteria,
  labels,
  status,
  statusLabels,
}: ResultsTextInput): Nullable<string> {
  switch (status) {
    case "error":
    case "ready":
    case "refreshing":
      return hasCriteria
        ? foundText({ counts, emptyLabel: statusLabels.empty, labels })
        : totalText({ counts, labels });
    case "loading":
      return statusLabels.loading;
    case "paused":
      return statusLabels.paused;
    case "updating":
      return statusLabels.updating;
    default:
      return assertNever(status);
  }
}

function totalText({
  counts: { baseTotal, filteredTotal, loadedCount },
  labels,
}: {
  counts: CollectionResultCounts;
  labels: CollectionResultsLabels;
}): Nullable<string> {
  const total = filteredTotal ?? baseTotal;
  if (total === undefined) return loadedCount === undefined ? null : labels.total(loadedCount);
  return loadedCount !== undefined && loadedCount < total
    ? labels.partial({ loaded: loadedCount, total })
    : labels.total(total);
}
