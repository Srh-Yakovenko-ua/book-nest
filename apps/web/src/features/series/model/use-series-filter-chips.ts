"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import type { SeriesAdvancedFilters, SeriesAttentionFilter } from "./series-derive";
import type { UseSeriesQueryResult } from "./use-series-query";

type RangeChipLabels = {
  from: (min: number) => string;
  range: (bounds: { max: number; min: number }) => string;
  to: (max: number) => string;
};

type SeriesChipLabelSources = {
  authorName: (id: string) => string;
  genreName: (key: string) => string;
};

type UseSeriesFilterChipsOptions = {
  advancedFilters: SeriesAdvancedFilters;
  attention: Nullable<SeriesAttentionFilter>;
  labelSources: SeriesChipLabelSources;
  setState: UseSeriesQueryResult["setState"];
};

export function useSeriesFilterChips({
  advancedFilters,
  attention,
  labelSources,
  setState,
}: UseSeriesFilterChipsOptions): ActiveFilterChip[] {
  const t = useTranslations("series.activeFilters");
  const tStatus = useTranslations("series.statusFilter");
  const tReading = useTranslations("series.readingFilter");
  const tCompleteness = useTranslations("series.filters.completeness");
  const tAttention = useTranslations("series.attention");
  const { authorIds, completeness, genres, reading, status } = advancedFilters;
  const chips: ActiveFilterChip[] = [];

  if (status !== null) {
    chips.push({
      key: "status",
      label: t("status", { label: tStatus(status) }),
      onRemove: () => void setState({ status: null }),
    });
  }

  if (reading !== null) {
    chips.push({
      key: "reading",
      label: t("reading", { label: tReading(reading) }),
      onRemove: () => void setState({ reading: null }),
    });
  }

  if (attention !== null) {
    chips.push({
      key: "attention",
      label: t("attention", { label: tAttention(`chip.${attention}`) }),
      onRemove: () => void setState({ attention: null }),
    });
  }

  const progressLabel = rangeChipLabel({
    labels: {
      from: (min) => t("progressFrom", { min }),
      range: ({ max, min }) => t("progressRange", { max, min }),
      to: (max) => t("progressTo", { max }),
    },
    max: advancedFilters.progressMax,
    min: advancedFilters.progressMin,
  });
  if (progressLabel !== null) {
    chips.push({
      key: "progress",
      label: progressLabel,
      onRemove: () => void setState({ progressMax: null, progressMin: null }),
    });
  }

  const booksLabel = rangeChipLabel({
    labels: {
      from: (min) => t("booksFrom", { min }),
      range: ({ max, min }) => t("booksRange", { max, min }),
      to: (max) => t("booksTo", { max }),
    },
    max: advancedFilters.booksMax,
    min: advancedFilters.booksMin,
  });
  if (booksLabel !== null) {
    chips.push({
      key: "books",
      label: booksLabel,
      onRemove: () => void setState({ booksMax: null, booksMin: null }),
    });
  }

  for (const value of completeness) {
    chips.push({
      key: `completeness:${value}`,
      label: t("completeness", { label: tCompleteness(value) }),
      onRemove: () =>
        void setState({ completeness: withoutValue({ removed: value, values: completeness }) }),
    });
  }

  for (const key of genres) {
    chips.push({
      key: `genre:${key}`,
      label: t("genre", { name: labelSources.genreName(key) }),
      onRemove: () => void setState({ genres: withoutValue({ removed: key, values: genres }) }),
    });
  }

  for (const id of authorIds) {
    chips.push({
      key: `author:${id}`,
      label: t("author", { name: labelSources.authorName(id) }),
      onRemove: () =>
        void setState({ authorIds: withoutValue({ removed: id, values: authorIds }) }),
    });
  }

  return chips;
}

function rangeChipLabel({
  labels,
  max,
  min,
}: {
  labels: RangeChipLabels;
  max: Nullable<number>;
  min: Nullable<number>;
}): Nullable<string> {
  if (min !== null && max !== null) return labels.range({ max, min });
  if (min !== null) return labels.from(min);
  if (max !== null) return labels.to(max);
  return null;
}

function withoutValue<Value extends string>({
  removed,
  values,
}: {
  removed: Value;
  values: Value[];
}): Nullable<Value[]> {
  const next = values.filter((value) => value !== removed);
  return next.length === 0 ? null : next;
}
