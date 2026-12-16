"use client";

import type { GenreGroupFacet } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { rangeLabel } from "@/lib/filter-chips";
import { formatNumber } from "@/lib/format";

import type { UseGenresQueryResult } from "./use-genres-query";

import { GENRES_QUERY, normalizeAdvancedFilters } from "./genres-query";

type UseGenresFilterChipsOptions = {
  groups: { data: GenreGroupFacet[] | undefined; isPending: boolean };
  query: UseGenresQueryResult;
};

export function useGenresFilterChips({
  groups,
  query,
}: UseGenresFilterChipsOptions): ActiveFilterChip[] {
  const t = useTranslations("genres.activeFilters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const locale = useLocale();
  const filters = normalizeAdvancedFilters(query.advancedFilters);
  const groupLabelByKey = new Map((groups.data ?? []).map((group) => [group.key, group.label]));
  const formatRating = (value: number) => formatNumber(value, locale, GENRES_QUERY.ratingFormat);

  const chips: ActiveFilterChip[] = filters.group.map((key) => ({
    key: `group:${key}`,
    label:
      groupLabelByKey.get(key) ?? (groups.isPending ? tCommon("loading") : tUnavailable("value")),
    onRemove: () =>
      query.applyAdvanced({ ...filters, group: filters.group.filter((item) => item !== key) }),
  }));

  const booksChip = rangeLabel({
    from: (value) => t("booksFrom", { value }),
    max: filters.booksMax,
    min: filters.booksMin,
    range: (min, max) => t("booksRange", { max, min }),
    to: (value) => t("booksTo", { value }),
  });
  if (booksChip !== null) {
    chips.push({
      key: "books",
      label: booksChip,
      onRemove: () => query.applyAdvanced({ ...filters, booksMax: null, booksMin: null }),
    });
  }

  const ratingChip = rangeLabel({
    from: (value) => t("ratingFrom", { value: formatRating(value) }),
    max: filters.ratingMax,
    min: filters.ratingMin,
    range: (min, max) => t("ratingRange", { max: formatRating(max), min: formatRating(min) }),
    to: (value) => t("ratingTo", { value: formatRating(value) }),
  });
  if (ratingChip !== null) {
    chips.push({
      key: "rating",
      label: ratingChip,
      onRemove: () => query.applyAdvanced({ ...filters, ratingMax: null, ratingMin: null }),
    });
  }

  return chips;
}
